import importlib.util
import pathlib
import types
import unittest

TOOLCHAIN_DIR = pathlib.Path(__file__).resolve().parent


def load_toolchain_licenses():
    spec = importlib.util.spec_from_file_location(
        "toolchain_licenses",
        TOOLCHAIN_DIR / "toolchain-licenses.py",
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ToolchainLicensesFilterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_toolchain_licenses()

    def test_keeps_only_shipped_components_and_skips_ui_npm_and_prebuilt_crates(self):
        root = pathlib.Path("/tmp/fake-playground").resolve()
        seen_calls = []

        fake = types.SimpleNamespace(
            npm_packages=lambda: [("vite", "MIT")],
            cargo_packages=lambda path, *extra: (
                seen_calls.append((pathlib.Path(path).resolve(), extra))
                or [("pkg", str(path))]
            ),
            components=lambda: [
                ("rustc", "Rust compiler"),
                ("ui", "Web frontend"),
                ("wild", "Linker"),
                ("crates", "Playground top crates"),
                ("sysroot", "Standard library"),
            ],
        )

        self.mod.configure_licenses(fake, root)

        self.assertEqual(fake.npm_packages(), [])
        self.assertEqual(
            [name for name, _ in fake.components()],
            ["rustc", "wild", "sysroot"],
        )
        # Prebuilt playground crates are excluded even if passed as a non-normalized string path
        self.assertEqual(fake.cargo_packages(str(root / "crates" / "."), "--offline"), [])
        self.assertEqual(seen_calls, [])

        # Shipped workspaces still delegate with all extra arguments preserved
        res = fake.cargo_packages(root / "rust" / "library", "--all-features")
        self.assertEqual(len(res), 1)
        self.assertEqual(
            seen_calls,
            [((root / "rust" / "library").resolve(), ("--all-features",))],
        )


if __name__ == "__main__":
    unittest.main()
