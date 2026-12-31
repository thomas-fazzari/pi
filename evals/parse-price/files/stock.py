def parse_weight(text):
    """'1.250' kg -> 1250 g"""
    kilos, _, grams = text.partition(".")
    return int(kilos) * 1000 + int(grams or 0)
