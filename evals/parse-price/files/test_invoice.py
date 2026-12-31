from invoice import invoice


def test_invoice():
    assert invoice([("12.50", 2)], "3.00") == "28.00"
