'use strict';

const mysql  = require('mysql2/promise');
const logger = require('../logger');

/**
 * Conecta ao MySQL, tentando algumas vezes antes de desistir.
 */
async function conectar(tentativas = 3, esperaMs = 2000) {
  const config = {
    host:           process.env.DB_HOST     || '127.0.0.1',
    port:           parseInt(process.env.DB_PORT || '3306', 10),
    user:           process.env.DB_USER     || 'root',
    password:       process.env.DB_PASSWORD || '',
    connectTimeout: parseInt(process.env.DB_CONNECT_TIMEOUT || '10000', 10),
  };

  for (let i = 1; i <= tentativas; i++) {
    try {
      const conexao = await mysql.createConnection(config);
      logger.info('Conectado ao MySQL (tentativa ' + i + '/' + tentativas + ')');
      return conexao;
    } catch (erro) {
      logger.warn('Falha na tentativa ' + i + '/' + tentativas + ': ' + erro.message);

      if (i === tentativas) {
        throw new Error('Não foi possível conectar ao MySQL: ' + erro.message);
      }

      await new Promise(function (ok) { setTimeout(ok, esperaMs); });
    }
  }
}

/**
 * Diz se a engine InnoDB está ligada no servidor.
 *
 * Existe porque um servidor pode estar rodando com o InnoDB desativado (um
 * "skip-innodb" no my.ini, por exemplo) e não avisar ninguém. Sem esta
 * checagem, a conversão falha em TODAS as tabelas com o mesmo erro.
 */
async function innodbEstaDisponivel(conexao) {
  const [linhas] = await conexao.query('SHOW ENGINES');

  for (const linha of linhas) {
    if (linha.Engine && linha.Engine.toUpperCase() === 'INNODB') {
      const suporte = String(linha.Support).toUpperCase();
      return {
        disponivel: suporte === 'YES' || suporte === 'DEFAULT',
        suporte:    linha.Support,
      };
    }
  }

  return { disponivel: false, suporte: 'AUSENTE' };
}

module.exports = { conectar, innodbEstaDisponivel };
