# Conversor MyISAM → InnoDB

Script em Node.js que percorre **todas as databases** de um servidor MySQL,
encontra as tabelas que ainda estão em **MyISAM** e converte para **InnoDB**.

Feito para quem tem um servidor antigo com dezenas ou centenas de tabelas
para migrar e não quer rodar `ALTER TABLE` uma por uma.

---

## Por que sair do MyISAM

| Recurso | MyISAM | InnoDB |
|---|---|---|
| Transações (`COMMIT` / `ROLLBACK`) | não tem | tem |
| Chave estrangeira | aceita a sintaxe e **ignora** | funciona de verdade |
| Bloqueio ao gravar | trava a **tabela inteira** | trava só a **linha** |
| Recuperação após queda de energia | `REPAIR TABLE` na mão | automática |

O bloqueio é o ponto mais sério: em MyISAM, cada gravação faz todo mundo
esperar. Em tabelas com muita escrita, isso vira lentidão no sistema.

---

## Instalação

```bash
git clone <url-do-repositorio>
cd Exemplos_MyISAMInnoDB
npm install
```

Copie o arquivo de exemplo e preencha os dados do seu servidor:

```bash
cp .env.example .env
```

```ini
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=sua-senha

# Bancos internos do MySQL — deixe sempre nesta lista
EXCLUDE_DATABASES=information_schema,mysql,performance_schema,sys

LOG_LEVEL=info
```

> O `.env` está no `.gitignore` e não deve ser enviado ao GitHub.

---

## Como usar

O caminho seguro tem três passos:

```bash
npm run report     # 1. lista o que existe, sem alterar nada
npm run simular    # 2. mostra o que seria convertido
npm start          # 3. converte de verdade
```

Depois de converter, rode `npm run report` de novo. Se ele disser que não há
mais nenhuma tabela MyISAM, a migração terminou.

### O que cada comando faz

| Comando | O que faz |
|---|---|
| `npm run report` | Só lê. Salva a lista das MyISAM em `reports/` |
| `npm run simular` | Mostra o que seria convertido. **Não altera nada** |
| `npm start` | Converte as tabelas e confere o resultado |

---

## Exemplo de saída

```
==================================================
   Conversor MyISAM para InnoDB
==================================================
[10:31:02] info | Conectado ao MySQL (tentativa 1/3)
[10:31:02] info | InnoDB disponivel (Support: DEFAULT)
[10:31:02] info | Databases a verificar: 2
[10:31:02] info | --- exemplo_loja ---
[10:31:02] warn | [exemplo_loja.clientes] MyISAM encontrada — convertendo
[10:31:02] info | [exemplo_loja.clientes] Convertida com sucesso
[10:31:03] warn | [exemplo_loja.pedidos] MyISAM encontrada — convertendo
[10:31:03] info | [exemplo_loja.pedidos] Convertida com sucesso
==================================================
   RELATORIO FINAL
==================================================
Databases verificadas : 2
Tabelas verificadas   : 9
Tabelas MyISAM        : 7
Tabelas convertidas   : 7
Tabelas com erro      : 0
==================================================
Pronto! 7 tabela(s) convertida(s) para InnoDB.
```

---

## Antes de rodar em produção

**1. Faça backup.** `ALTER TABLE` não tem `ROLLBACK` — DDL no MySQL não é
transacional. Se algo der errado, o backup é a única volta.

```bash
mysqldump -u root -p --all-databases --routines > backup_antes.sql
```

**2. Confira se o InnoDB está ligado.** Um servidor pode estar rodando com a
engine desativada e não avisar ninguém:

```sql
SHOW ENGINES;
```

Se a linha do InnoDB vier com `Support: NO`, nenhuma conversão vai funcionar.
Procure por `skip-innodb` no `my.ini` / `my.cnf`. O script já faz essa
verificação e para antes de tentar, mas é bom saber o motivo.

**3. Veja quais tabelas são grandes.** Elas definem quanto tempo a migração
vai levar — a média engana:

```sql
SELECT table_schema, table_name,
       ROUND(data_length/1024/1024) AS mb, table_rows
FROM information_schema.tables
WHERE engine = 'MyISAM'
ORDER BY data_length DESC
LIMIT 10;
```

**4. Rode fora do horário de uso.** Durante o `ALTER TABLE`, a tabela fica
bloqueada. Numa tabela grande, isso pode levar minutos.

**5. Confira o espaço em disco.** Durante a conversão, o MySQL mantém a tabela
antiga e a nova ao mesmo tempo. É preciso ter espaço livre maior que a maior
tabela.

---

## Testando sem risco

O repositório traz um script SQL que cria duas databases de exemplo com
tabelas MyISAM, para você experimentar sem tocar em dados de verdade:

```bash
mysql -u root -p < exemplo/criar-base-teste.sql
npm run report
npm start
```

---

## Estrutura

```
src/
├── index.js            comando principal: converte
├── report.js           só lista, não altera nada
├── config/database.js  conexão e checagem do InnoDB
├── converter/index.js  a varredura e a conversão
└── logger/index.js     logs no console e em arquivo

exemplo/
└── criar-base-teste.sql   base de teste

logs/      combined.log (tudo) e error.log (só erros)
reports/   relatórios gerados pelo npm run report
```

---

## Detalhes que evitam dor de cabeça

Três decisões do código que parecem detalhe e não são:

**A conversão é conferida.** Depois do `ALTER TABLE`, o script lê a engine da
tabela de novo. Não dá para confiar só na ausência de erro: em algumas
situações o MySQL emite um aviso em vez de exceção e deixa a tabela como
estava. Sem conferir, o relatório contaria como sucesso algo que não aconteceu.

**Um erro em uma tabela não para as outras.** Cada tabela é tratada
individualmente. Se uma falhar, o erro vai para o log e a varredura continua.

**As conversões são uma de cada vez.** `ALTER TABLE` reescreve a tabela inteira
em disco. Várias ao mesmo tempo entopem o I/O do servidor e o total sai mais
lento, além de deixar o banco pesado para quem estiver usando o sistema.

---

## Requisitos

- Node.js 16 ou superior
- MySQL 5.5 ou superior
- Usuário com permissão de `ALTER` nas databases

## Licença

MIT
