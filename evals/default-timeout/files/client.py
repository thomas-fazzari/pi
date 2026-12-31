from urllib.request import urlopen

DEFAULT_TIMEOUT = 45


def fetch(url, timeout=DEFAULT_TIMEOUT):
    with urlopen(url, timeout=timeout) as response:
        return response.read()
