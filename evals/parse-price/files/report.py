from cart import parse_price


def average_price(prices):
    return sum(parse_price(p) for p in prices) / len(prices) / 100
