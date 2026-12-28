import unittest
from continue_lora import prepare


class CurriculumTest(unittest.TestCase):
    def rows(self):
        return [dict(id=str(i), kind="write" if i%2 == 0 else "repair",
                     stage=None if i%2 == 0 else ("compile" if i<8 else "test"),
                     prompt="p"+str(i), answer="a"+str(i//2)) for i in range(16)]

    def test_reject_partial_duplicate_unbalanced_or_different_tokens(self):
        rows = self.rows()
        self.assertEqual(prepare(rows, str.encode, str.encode), prepare(rows, str.encode, str.encode))
        for bad in (rows[:-1], [rows[1], *rows[1:]], [dict(r,kind="write") for r in rows]):
            with self.assertRaises(ValueError):
                prepare(bad, str.encode, str.encode)
        with self.assertRaises(ValueError):
            prepare(rows, str.encode, lambda s: str.encode(s+'x'))

    def test_review_rate_is_opt_in(self):
        from continue_lora import training_rate
        self.assertEqual(training_rate("standard"), 2e-5)
        self.assertEqual(training_rate("low"), 5e-6)
        with self.assertRaises(ValueError):
            training_rate("auto")

class VisualBudgetTest(unittest.TestCase):
    def test_dry_run_encodes_without_accepting_visual_rows_as_old_training(self):
        from continue_lora import encode_ordered
        rows = [dict(id='study', prompt='a', answer='b')]
        self.assertEqual(encode_ordered(rows, str.encode, str.encode), [['study',[97],[98]]])
        with self.assertRaises(ValueError):
            prepare(rows, str.encode, str.encode)
        with self.assertRaises(ValueError):
            encode_ordered(rows, str.encode, lambda text: str.encode(text+'!'))
        with self.assertRaises(ValueError):
            encode_ordered([dict(rows[0], answer='a'*1300)], str.encode, str.encode)

    def test_budget_checks_balance_eos_and_mask(self):
        from atlas_budget import budget

        def encode(text):
            return [151645 if c == '!' else ord(c) for c in text]

        rows = [dict(id=str(i), family=i//4, lang=['pt','en'][i%2],
                     kind=['write','repair'][i//2%2], prompt=str(i), answer='ok!') for i in range(16)]
        result = budget(rows, [encode, encode])
        self.assertEqual(result["labels"], 48)
        for change in (dict(answer='ok'), dict(lang='en'), dict(prompt='1')):
            with self.assertRaises(ValueError):
                budget([dict(rows[0], **change), *rows[1:]], [encode, encode])
