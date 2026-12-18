const env = require('../config/env');

class AppError extends Error {
  constructor(message, statusCode = 400, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

function notFoundHandler(req, res, next) {
  next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 404));
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Ocurrió un error inesperado en el servidor.';
  let details = err.details || undefined;

  if (err.name === 'SequelizeUniqueConstraintError') {
    statusCode = 409;
    message = 'Ya existe un registro con ese valor único.';
    details = err.errors?.map((e) => e.message);
  } else if (err.name === 'SequelizeValidationError') {
    statusCode = 400;
    message = 'Los datos ingresados no son válidos.';
    details = err.errors?.map((e) => e.message);
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Tu sesión expiró o no es válida. Por favor inicia sesión nuevamente.';
  }

  if (statusCode >= 500 && env.NODE_ENV !== 'test') {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json({
    ok: false,
    message,
    ...(details ? { details } : {}),
    ...(env.NODE_ENV === 'development' && statusCode >= 500 ? { stack: err.stack } : {}),
  });
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
