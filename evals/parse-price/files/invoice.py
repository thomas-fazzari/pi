from cart import parse_price, total


def invoice(lines, shipping):
    amount = total(lines) + parse_price(shipping)
    return f"{amount // 100}.{amount % 100:02d}"
