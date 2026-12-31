"""Shopping cart totals. Prices are integer cents everywhere."""


def parse_price(text):
    """'12.50' -> 1250"""
    units, _, cents = text.partition(".")
    return int(units) * 100 + int(cents or 0)


def total(lines):
    return sum(parse_price(price) * quantity for price, quantity in lines)
