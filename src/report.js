'use strict';

require('dotenv').config();

const fs   = require('fs');
const path = require('path');

const logger = require('./logger');
const { conectar } = require('./config/database');
const { listarDatabases, listarTabelas, apenasMyISAM } = require('./converter');

const LINHA = '==================================================';

/**
 * Faz a mesma varredura do conversor, mas NAO altera nada.
 * Serve para ver o que existe antes de converter — e, rodando de novo depois,
 * para conferir o que sobrou.
 */
async function principal() {
  logger.info(LINHA);
  logger.info('   Relatorio de tabelas MyISAM');
  logger.info(LINHA);

  let conexao;
  try {
    conexao = await conectar();
  } catch (erro) {
    logger.error(erro.message);
    process.exit(1);
  }

  const databases = await listarDatabases(conexao);
  logger.info('Databases a verificar: ' + databases.length);

  const linhas = [];
  let databasesComMyISAM = 0;
  let totalMyISAM = 0;

  for (const database of databases) {
    let todas;
    try {
      todas = await listarTabelas(conexao, database);
    } catch (erro) {
      logger.error('Nao foi possivel ler "' + database + '": ' + erro.message);
      continue;
    }

    const myisam = apenasMyISAM(todas);

    if (myisam.length === 0) {
      logger.info('[' + database + '] Nenhuma tabela MyISAM.');
      continue;
    }

    databasesComMyISAM++;
    totalMyISAM += myisam.length;

    logger.warn('[' + database + '] ' + myisam.length + ' tabela(s) MyISAM');

    for (const tabela of myisam) {
      linhas.push(database + ': ' + tabela.Name);
    }
  }

  await conexao.end();

  // Salva o arquivo com a data e a hora no nome, para nao sobrescrever o
  // relatorio anterior.
  const pasta = path.resolve(process.cwd(), 'reports');
  if (!fs.existsSync(pasta)) {
    fs.mkdirSync(pasta, { recursive: true });
  }

  const marca   = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
  const arquivo = 'myisam_' + marca + '.txt';

  fs.writeFileSync(path.join(pasta, arquivo), linhas.join('\n') + '\n', 'utf8');

  logger.info(LINHA);
  logger.info('Relatorio salvo em: reports/' + arquivo);
  logger.info('Databases verificadas : ' + databases.length);
  logger.info('Databases com MyISAM  : ' + databasesComMyISAM);
  logger.info('Total de tabelas      : ' + totalMyISAM);
  logger.info(LINHA);

  if (totalMyISAM === 0) {
    logger.info('Nenhuma tabela MyISAM no servidor. Migracao concluida!');
  }
}

principal().catch(function (erro) {
  logger.error('Erro inesperado: ' + erro.message);
  process.exit(1);
});
