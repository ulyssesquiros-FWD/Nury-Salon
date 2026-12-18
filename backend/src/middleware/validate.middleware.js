const { AppError } = require('./error.middleware');

function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(
        new AppError(
          details[0]?.message || 'Revisa los datos ingresados e intenta de nuevo.',
          400,
          details
        )
      );
    }

    req[target] = result.data;
    return next();
  };
}

module.exports = { validate };
