const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const { AppError } = require('./error.middleware');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError('Debes iniciar sesión para acceder a esta sección.', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Token de acceso no proporcionado.', 401);
    }

    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findByPk(decoded.sub);

    if (!user || !user.isActive) {
      throw new AppError('Tu cuenta no está activa o no existe.', 401);
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Tu sesión expiró o no es válida. Inicia sesión nuevamente.', 401));
    }
    return next(err);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('No autenticado.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('No tienes permisos para realizar esta acción.', 403));
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
};
