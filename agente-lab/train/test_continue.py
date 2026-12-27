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
