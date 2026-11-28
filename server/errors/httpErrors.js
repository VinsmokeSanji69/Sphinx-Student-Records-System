class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
  }
}

class ValidationError extends HttpError {
  constructor(code, message) {
    super(400, code, message);
  }
}

class ConflictError extends HttpError {
  constructor(code, message) {
    super(409, code, message);
  }
}

class NotFoundError extends HttpError {
  constructor(code, message) {
    super(404, code, message);
  }
}

module.exports = {
  ConflictError,
  HttpError,
  NotFoundError,
  ValidationError,
};
