'use strict';

const winston = require('winston');
const path    = require('path');
const fs      = require('fs');

// Cria a pasta de logs se ela ainda não existir.
const pastaLogs = path.resolve(process.cwd(), 'logs');
if (!fs.existsSync(pastaLogs)) {
  fs.mkdirSync(pastaLogs, { recursive: true });
}

// No console: hora curta e colorido, para acompanhar a execução.
const formatoConsole = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(function (info) {
    return '[' + info.timestamp + '] ' + info.level + ' | ' + info.message;
  })
);

// No arquivo: data completa e SEM cor.
// Código de cor dentro de arquivo de log vira lixo no bloco de notas.
const formatoArquivo = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(function (info) {
    return '[' + info.timestamp + '] ' + info.level.toUpperCase() + ' | ' + info.message;
  })
);

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  transports: [
    new winston.transports.Console({ format: formatoConsole }),

    // Todos os logs.
    new winston.transports.File({
      filename: path.join(pastaLogs, 'combined.log'),
      format:   formatoArquivo,
    }),

    // Só os erros. Quando muita coisa falha, é aqui que se descobre o motivo
    // sem precisar procurar no meio de mil linhas.
    new winston.transports.File({
      filename: path.join(pastaLogs, 'error.log'),
      level:    'error',
      format:   formatoArquivo,
    }),
  ],
});

module.exports = logger;
