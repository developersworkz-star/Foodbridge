class DomainError(Exception):
    """A business-rule failure with a safe, user-readable message."""
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
