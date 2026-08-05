-- ---------------------------------------------------------------
-- Base de teste para experimentar a conversão MyISAM → InnoDB
-- sem tocar em dados de verdade.
--
--   mysql -u root -p < exemplo/criar-base-teste.sql
--
-- Cria duas databases com tabelas MyISAM, uma tabela já em InnoDB
-- (para provar que o script a ignora) e uma tabela com FULLTEXT
-- (o caso que merece conferência depois da conversão).
-- ---------------------------------------------------------------

DROP DATABASE IF EXISTS exemplo_loja;
DROP DATABASE IF EXISTS exemplo_central;

CREATE DATABASE exemplo_loja    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE exemplo_central CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── exemplo_loja ────────────────────────────────────────────────
USE exemplo_loja;

CREATE TABLE clientes (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  nome  VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=MyISAM;

CREATE TABLE pedidos (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT NOT NULL,
  total      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  KEY idx_cliente (cliente_id)
) ENGINE=MyISAM;

CREATE TABLE pagamentos_log (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT NOT NULL,
  mensagem  TEXT,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=MyISAM;

-- Tabela com FULLTEXT: converte normalmente do MySQL 5.6 em diante,
-- mas o comportamento da busca não é idêntico ao do MyISAM.
-- Teste a busca depois de converter.
CREATE TABLE produtos (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  nome      VARCHAR(200) NOT NULL,
  descricao TEXT,
  FULLTEXT KEY ft_busca (nome, descricao)
) ENGINE=MyISAM;

-- Esta JÁ é InnoDB: o script deve ignorá-la sem reclamar.
CREATE TABLE sessoes (
  id      VARCHAR(64) PRIMARY KEY,
  dados   TEXT,
  expira  DATETIME
) ENGINE=InnoDB;

INSERT INTO clientes (nome, email) VALUES
  ('Ana Paula',  'ana@exemplo.test'),
  ('Bruno Reis', 'bruno@exemplo.test'),
  ('Carla Dias', 'carla@exemplo.test');

INSERT INTO pedidos (cliente_id, total) VALUES (1, 199.90), (2, 49.00), (1, 320.50);

INSERT INTO produtos (nome, descricao) VALUES
  ('Caneca mágica', 'Muda de cor com líquido quente'),
  ('Caderno pautado', 'Capa dura, 200 folhas');

-- ── exemplo_central ─────────────────────────────────────────────
USE exemplo_central;

CREATE TABLE atendimentos (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  assunto   VARCHAR(200) NOT NULL,
  aberto_em DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=MyISAM;

CREATE TABLE com_cidades (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  nome  VARCHAR(120) NOT NULL,
  uf    CHAR(2) NOT NULL
) ENGINE=MyISAM;

CREATE TABLE com_estados (
  uf    CHAR(2) PRIMARY KEY,
  nome  VARCHAR(120) NOT NULL
) ENGINE=MyISAM;

INSERT INTO com_estados (uf, nome) VALUES ('SP','São Paulo'), ('RJ','Rio de Janeiro'), ('MG','Minas Gerais');
INSERT INTO com_cidades (nome, uf) VALUES ('Santo André','SP'), ('Niterói','RJ'), ('Uberlândia','MG');
INSERT INTO atendimentos (assunto) VALUES ('Troca de produto'), ('Dúvida no pagamento');

-- ── Conferência ─────────────────────────────────────────────────
SELECT table_schema AS banco, table_name AS tabela, engine
FROM information_schema.tables
WHERE table_schema IN ('exemplo_loja','exemplo_central')
ORDER BY table_schema, engine, table_name;
