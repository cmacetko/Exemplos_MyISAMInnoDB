'use strict';

require('dotenv').config();

const logger = require('./logger');
const { conectar, innodbEstaDisponivel } = require('./config/database');
const { converterTudo } = require('./converter');

const LINHA = '==================================================';

async function principal() {
  // node src/index.js --simular  → mostra o que faria, sem alterar nada
  const simular = process.argv.indexOf('--simular') !== -1;

  logger.info(LINHA);
  logger.info('   Conversor MyISAM para InnoDB');
  if (simular) logger.info('   MODO SIMULACAO — nada sera alterado');
  logger.info(LINHA);

  let conexao;
  try {
    conexao = await conectar();
  } catch (erro) {
    logger.error(erro.message);
    process.exit(1);
  }

  // Confere o InnoDB ANTES de tentar converter.
  // Sem isso, um servidor com o InnoDB desligado faria o script falhar uma vez
  // por tabela — centenas de erros para uma causa só.
  const innodb = await innodbEstaDisponivel(conexao);

  if (!innodb.disponivel) {
    logger.error('O InnoDB nao esta disponivel neste servidor (Support: ' + innodb.suporte + ').');
    logger.error('Nenhuma tabela foi alterada.');
    logger.error('Verifique o my.ini / my.cnf e remova a linha "skip-innodb", se existir.');
    await conexao.end();
    process.exit(1);
  }

  logger.info('InnoDB disponivel (Support: ' + innodb.suporte + ')');

  let total;
  try {
    total = await converterTudo(conexao, simular);
  } catch (erro) {
    logger.error('Erro durante a conversao: ' + erro.message);
    await conexao.end();
    process.exit(1);
  }

  await conexao.end();

  logger.info(LINHA);
  logger.info('   RELATORIO FINAL');
  logger.info(LINHA);
  logger.info('Databases verificadas : ' + total.databases);
  logger.info('Tabelas verificadas   : ' + total.tabelas);
  logger.info('Tabelas MyISAM        : ' + total.myisam);

  if (simular) {
    logger.info(LINHA);
    logger.warn(total.myisam + ' tabela(s) seriam convertidas.');
    logger.warn('Rode sem --simular para converter de verdade.');
    return;
  }

  logger.info('Tabelas convertidas   : ' + total.convertidas);
  logger.info('Tabelas com erro      : ' + total.comErro);
  logger.info(LINHA);

  if (total.comErro > 0) {
    logger.warn('Houve erros. Veja o arquivo logs/error.log.');
    process.exitCode = 1;
  } else if (total.convertidas > 0) {
    logger.info('Pronto! ' + total.convertidas + ' tabela(s) convertida(s) para InnoDB.');
  } else if (total.myisam === 0) {
    logger.info('Nenhuma tabela MyISAM encontrada. Tudo ja esta em InnoDB.');
  }
}

principal().catch(function (erro) {
  logger.error('Erro inesperado: ' + erro.message);
  process.exit(1);
});
