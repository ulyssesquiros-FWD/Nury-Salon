const env = require('./env');

const sslDialectOptions = env.DB_SSL
  ? {
      ssl: {
        require: true,
        rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED,
      },
    }
  : {
      allowPublicKeyRetrieval: true,
    };

const baseConfig = {
  username: env.DB_USER,
  password: env.DB_PASSWORD,
  host: env.DB_HOST,
  port: env.DB_PORT,
  dialect: 'mysql',
  timezone: '-06:00',
  dialectOptions: {
    charset: 'utf8mb4',
    decimalNumbers: true,
    ...sslDialectOptions,
  },
  define: {
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  },
};

module.exports = {
  development: {
    ...baseConfig,
    database: env.DB_NAME,
    logging: false,
  },
  test: {
    ...baseConfig,
    database: env.DB_TEST_NAME,
    logging: false,
  },
  production: {
    ...baseConfig,
    database: env.DB_NAME,
    logging: false,
    pool: {
      max: 10,
      min: 2,
      acquire: 30000,
      idle: 10000,
    },
  },
};
