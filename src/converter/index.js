'use strict';

const logger = require('../logger');

/**
 * Lista as databases do servidor, tirando as que estão no EXCLUDE_DATABASES.
 *
 * Os bancos internos do MySQL (mysql, information_schema...) PRECISAM ficar de
 * fora: eles guardam as permissões do próprio servidor e várias tabelas deles
 * nem podem ser InnoDB.
 */
async function listarDatabases(conexao) {
  const texto = process.env.EXCLUDE_DATABASES
    || 'information_schema,mysql,performance_schema,sys';

  const excluidas = texto.split(',').map(function (d) {
    return d.trim().toLowerCase();
  });

  const [linhas] = await conexao.query('SHOW DATABASES');

  return linhas
    .map(function (l) { return l.Database; })
    .filter(function (db) { return excluidas.indexOf(db.toLowerCase()) === -1; });
}

/**
 * Devolve as tabelas MyISAM de uma database.
 *
 * Usa SHOW TABLE STATUS (e não SHOW TABLES) porque ele já traz a engine e o
 * tamanho de todas as tabelas de uma vez, em vez de uma consulta por tabela.
 */
async function listarTabelas(conexao, database) {
  const [linhas] = await conexao.query('SHOW TABLE STATUS IN `' + database + '`');
  return linhas;
}

/**
 * Filtra só as MyISAM de uma lista de tabelas.
 */
function apenasMyISAM(linhas) {
  return linhas.filter(function (linha) {
    // O "linha.Engine &&" evita quebrar em tabela corrompida, que vem com
    // Engine = null. O toUpperCase() é porque o MySQL às vezes devolve
    // "MyISAM", às vezes "MYISAM" — comparar direto falha calado no servidor.
    return linha.Engine && linha.Engine.toUpperCase() === 'MYISAM';
  });
}

/**
 * Converte uma tabela para InnoDB e confere se realmente mudou.
 */
async function converterTabela(conexao, database, tabela) {
  logger.warn('[' + database + '.' + tabela + '] MyISAM encontrada — convertendo');

  try {
    await conexao.query(
      'ALTER TABLE `' + database + '`.`' + tabela + '` ENGINE=InnoDB'
    );

    // Confere lendo a engine de novo.
    // Não dá para confiar só na ausência de erro: em algumas situações o MySQL
    // emite um aviso em vez de exceção e deixa a tabela como estava. Sem esta
    // conferência, o relatório contaria como sucesso uma conversão que não
    // aconteceu.
    const [linhas] = await conexao.query(
      'SHOW TABLE STATUS IN `' + database + '` LIKE ?',
      [tabela]
    );

    const engine = linhas.length > 0 ? linhas[0].Engine : 'DESCONHECIDA';

    if (engine.toUpperCase() === 'INNODB') {
      logger.info('[' + database + '.' + tabela + '] Convertida com sucesso');
      return true;
    }

    logger.error('[' + database + '.' + tabela + '] Falhou — engine ainda é ' + engine);
    return false;

  } catch (erro) {
    // Devolve false em vez de deixar o erro subir: uma tabela com problema não
    // pode interromper a conversão de todas as outras.
    logger.error('[' + database + '.' + tabela + '] Erro: ' + erro.message);
    return false;
  }
}

/**
 * Percorre todas as databases e converte as tabelas MyISAM.
 *
 * Com simular = true, apenas mostra o que faria, sem alterar nada.
 */
async function converterTudo(conexao, simular) {
  const total = {
    databases:   0,
    tabelas:     0,
    myisam:      0,
    convertidas: 0,
    comErro:     0,
  };

  const databases = await listarDatabases(conexao);
  total.databases = databases.length;

  logger.info('Databases a verificar: ' + databases.length);

  for (const database of databases) {
    logger.info('--- ' + database + ' ---');

    let todas;
    try {
      todas = await listarTabelas(conexao, database);
    } catch (erro) {
      // Acontece em servidor compartilhado: o SHOW DATABASES lista o banco do
      // vizinho, mas não temos permissão de ler. Segue para o próximo.
      logger.error('Não foi possível ler "' + database + '": ' + erro.message);
      continue;
    }

    const tabelas = apenasMyISAM(todas);

    total.tabelas += todas.length;
    total.myisam  += tabelas.length;

    if (tabelas.length === 0) {
      logger.info('[' + database + '] Nenhuma tabela MyISAM.');
      continue;
    }

    for (const tabela of tabelas) {
      if (simular) {
        logger.info('[' + database + '.' + tabela.Name + '] (simulação) seria convertida');
        continue;
      }

      const deuCerto = await converterTabela(conexao, database, tabela.Name);

      if (deuCerto) {
        total.convertidas++;
      } else {
        total.comErro++;
      }
    }
  }

  return total;
}

module.exports = { converterTudo, listarDatabases, listarTabelas, apenasMyISAM };
