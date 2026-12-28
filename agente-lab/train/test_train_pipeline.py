import importlib.util
import pathlib
import unittest

TRAIN_DIR = pathlib.Path(__file__).resolve().parent


def load_module(name, filename):
    spec = importlib.util.spec_from_file_location(name, TRAIN_DIR / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ToGgufMappingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.to_gguf = load_module("to_gguf", "to_gguf.py")

    def test_maps_top_level_and_layer_tensors_to_hf_names(self):
        self.assertEqual(
            self.to_gguf.hf_tensor_name("token_embd.weight"),
            "model.embed_tokens.weight",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("output.weight"),
            "lm_head.weight",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("output_norm.weight"),
            "model.norm.weight",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("blk.0.attn_q.weight"),
            "model.layers.0.self_attn.q_proj.weight",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("blk.0.attn_k.bias"),
            "model.layers.0.self_attn.k_proj.bias",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("blk.14.ffn_down.weight"),
            "model.layers.14.mlp.down_proj.weight",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("blk.7.attn_norm.weight"),
            "model.layers.7.input_layernorm.weight",
        )
        self.assertEqual(
            self.to_gguf.hf_tensor_name("blk.7.ffn_norm.weight"),
            "model.layers.7.post_attention_layernorm.weight",
        )

    def test_v8_precision_is_independent_of_gguf_mould(self):
        for axis in ("q", "k"):
            self.assertEqual(self.to_gguf.hf_tensor_name(f"blk.4.attn_{axis}_norm.weight"),
                             f"model.layers.4.self_attn.{axis}_norm.weight")
        self.assertEqual(self.to_gguf.v8_type("output.weight", 2), "Q8_0")
        self.assertEqual(self.to_gguf.v8_type("token_embd.weight", 2), "Q5_0")
        self.assertEqual(self.to_gguf.v8_type("blk.2.ffn_gate.weight", 2), "Q5_0")
        self.assertEqual(self.to_gguf.v8_type("blk.2.attn_q.bias", 1), "F32")
        with self.assertRaises(ValueError):
            self.to_gguf.v8_type("unknown", 3)

    def test_rejects_unknown_tensor_part(self):
        with self.assertRaises(KeyError):
            self.to_gguf.hf_tensor_name("blk.0.unknown_proj.weight")

    def test_filters_internal_gguf_and_architecture_fields(self):
        self.assertFalse(self.to_gguf.should_copy_field("GGUF.version"))
        self.assertFalse(self.to_gguf.should_copy_field("GGUF.tensor_count"))
        self.assertFalse(self.to_gguf.should_copy_field("general.architecture"))
        self.assertTrue(self.to_gguf.should_copy_field("general.name"))
        self.assertTrue(self.to_gguf.should_copy_field("tokenizer.ggml.tokens"))


class TrainDatasetSplitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.train_mod = load_module("train_script", "train.py")

    def _sample_rows(self):
        rows = []
        # 12 seeds -> seeds[5::11] holds out index 5 ("s05")
        for idx in range(12):
            seed = f"s{idx:02d}"
            rows.append({"id": f"{seed}:write", "seed": seed, "kind": "write"})
            rows.append(
                {
                    "id": f"{seed}:rep-none",
                    "seed": seed,
                    "kind": "repair",
                    "autofix": "none",
                }
            )
            rows.append(
                {
                    "id": f"{seed}:rep-sure",
                    "seed": seed,
                    "kind": "repair",
                    "autofix": "sure",
                }
            )
        # Variants 0..7 -> index 6 is held out (6 % 7 == 6)
        for v in range(8):
            rows.append(
                {
                    "id": f"tpl:{v}",
                    "seed": "tpl",
                    "kind": "write",
                    "variant": True,
                }
            )
        # Composed pictures
        for c in range(3):
            rows.append(
                {
                    "id": f"comp:{c}",
                    "seed": "v_compose",
                    "kind": "write",
                    "variant": True,
                }
            )
        # Real mistakes kept separate unless real_repairs != 0
        for r in range(2):
            rows.append(
                {
                    "id": f"real:{r}",
                    "seed": "s00",
                    "kind": "repair",
                    "real": True,
                }
            )
        return rows

    def test_holds_out_every_eleventh_seed_and_seventh_variant_without_leakage(self):
        splits = self.train_mod.prepare_splits(
            self._sample_rows(),
            seed=7,
            write_copies=3,
        )
        self.assertEqual(splits["held"], {"s05"})
        train_ids = [r["id"] for r in splits["train"]]
        self.assertNotIn("s05:write", train_ids)
        self.assertNotIn("s05:rep-none", train_ids)
        self.assertNotIn("tpl:6", train_ids)
        # Non-held write example appears write_copies times
        self.assertEqual(train_ids.count("s00:write"), 3)
        # Non-held variant appears once
        self.assertEqual(train_ids.count("tpl:5"), 1)
        # Held evaluation sets contain only the held seed (write + non-autofix) and held variant
        self.assertEqual(
            [r["id"] for r in splits["check"]],
            ["s05:write", "s05:rep-none"],
        )
        self.assertEqual([r["id"] for r in splits["check_variants"]], ["tpl:6"])
        # Real repairs excluded by default
        self.assertFalse(any(r.get("real") for r in splits["train"]))

    def test_real_repairs_preserve_base_sampling_and_compose_filter_works(self):
        rows = self._sample_rows()
        base = self.train_mod.prepare_splits(rows, seed=11, compose=-1)
        self.assertFalse(any(r["seed"] == "v_compose" for r in base["train"]))

        with_real = self.train_mod.prepare_splits(
            rows,
            seed=11,
            compose=-1,
            real_repairs=1,
        )
        non_real_ids = [r["id"] for r in with_real["train"] if not r.get("real")]
        real_ids = [r["id"] for r in with_real["train"] if r.get("real")]
        self.assertEqual(non_real_ids, [r["id"] for r in base["train"]])
        self.assertEqual(len(real_ids), 1)

        one_composed = self.train_mod.prepare_splits(rows, seed=11, compose=1)
        composed_ids = [
            r["id"] for r in one_composed["train"] if r["seed"] == "v_compose"
        ]
        self.assertEqual(composed_ids, ["comp:0"])

    def test_local_checkpoint_identity_binds_weights_and_content(self):
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            for name in ['model.safetensors', 'config.json', 'tokenizer.json', 'tokenizer_config.json', 'examples.jsonl']:
                (root / name).write_text(name)
            identity = self.train_mod.local_identity
            before = identity(root, root / 'examples.jsonl')
            (root / 'model.safetensors').write_text('changed')
            after = identity(root, root / 'examples.jsonl')
            self.assertNotEqual(before, after)
            (root / 'examples.jsonl').write_text('changed')
            self.assertNotEqual(after, identity(root, root / 'examples.jsonl'))
            self.assertNotIn(str(root), before)

    def test_remote_checkpoint_binds_revision_and_examples_even_with_same_ids(self):
        import tempfile
        train = self.train_mod
        def key(revision):
            rows, digest = train.read_examples(path)
            identity = train.remote_identity("Qwen/Base", revision, digest)
            return train.checkpoint_key(identity, rank=16, lr=1e-4, epochs=1, max_tokens=1300,
                                        seed=1, order_ids=[row["id"] for row in rows])
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "examples.jsonl"
            path.write_text('{"id":"same","answer":"red"}')
            before = key("rev-a")
            self.assertEqual(before, key("rev-a"))
            self.assertNotEqual(before, key("rev-b"))
            path.write_text('{"id":"same","answer":"blue"}')
            self.assertNotEqual(before, key("rev-a"))

    def test_training_boundary_retains_answer_and_masks_only_remaining_prompt(self):
        encode = self.train_mod.training_sequence
        prompt, answer = [1, 2, 3], [4, 151645]
        self.assertEqual(encode(prompt, answer, 5), ([1, 2, 3, 4, 151645], [-100]*3+answer))
        self.assertEqual(encode(prompt, answer, 4), ([2, 3, 4, 151645], [-100]*2+answer))
        self.assertEqual(encode(prompt, answer, 1), ([151645], [151645]))

    def test_checkpoint_key_tracks_hyperparameters_and_exact_order(self):
        k1 = self.train_mod.checkpoint_key(
            "Qwen/Base",
            rank=16,
            lr=1e-4,
            epochs=1,
            max_tokens=1100,
            seed=1,
            order_ids=["a", "b"],
        )
        k2 = self.train_mod.checkpoint_key(
            "Qwen/Base",
            rank=16,
            lr=1e-4,
            epochs=1,
            max_tokens=1100,
            seed=1,
            order_ids=["b", "a"],
        )
        self.assertNotEqual(k1, k2)


if __name__ == "__main__":
    unittest.main()
