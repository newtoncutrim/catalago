# Bela Vitta Store

Catálogo online com carrinho e pedido pelo WhatsApp, com painel para administrar a loja.

## Acesso
| O quê | Endereço |
|---|---|
| Loja (link para o Instagram) | `https://SEU_DOMINIO` |
| Painel | `https://SEU_DOMINIO/admin` |

A senha do painel é a `ADMIN_SENHA` do arquivo `.env`. Não há usuário. Para trocar a senha, edite o `.env` e rode `make up`.
Para sair do painel, feche a aba do navegador.

## Instalação
Precisa de: servidor Linux com Docker, Docker Compose e make; domínio apontando para o IP do servidor; portas 80 e 443 abertas.

```bash
make up      # primeira vez: cria o .env
nano .env    # preencha DOMINIO e ADMIN_SENHA (8+ caracteres; use uma senha longa e sem #, $ ou aspas)
make up      # constrói e sobe
```

Para testar no próprio computador, use `DOMINIO=localhost` e acesse `https://localhost` (o navegador avisa sobre o certificado).

## Primeiros passos no painel
1. Em **Loja e contato**, coloque título, frase, WhatsApp (55 + DDD + número, só dígitos), endereço, horário, pagamento e Instagram. Toque em **Salvar loja**.
2. Em **Promoções**, marque as peças de teste (**Selecionar todos**, antes de cadastrar as suas) e toque em **Remover selecionados**.
3. Em **Produtos**, cadastre as peças.
4. Faça um pedido de teste pelo celular.

## Seções do painel
**Produtos:** nome, descrição, preço, preço antigo, etiqueta "Últimas peças" e até 4 fotos (JPG, PNG ou WebP). Use **Editar** ou **Remover** na lista. Ao editar, fotos novas substituem todas as antigas.

**Promoções**
- Desconto na loja toda: calculado sobre o preço normal; 0 desliga. Não soma com a oferta da peça (vale o menor preço).
- Desconto à vista e por quantidade (padrão: 5% e 10% a partir de 4 peças). Não somam entre si, vale o maior. Aplicam-se no carrinho, inclusive sobre peças em promoção.
- Em vários produtos: marque as peças na lista de Produtos e aplique, tire a oferta ou remova.

**Mensagem de boas-vindas:** liga ou desliga a janela e muda título, mensagem e botão. Mensagem em branco usa o texto automático dos descontos. Texto próprio não altera o cálculo.

**Loja e contato:** dados do topo, do rodapé e o número que recebe pedidos e dúvidas. Importar um catálogo antigo substitui os produtos atuais.

## Como a cliente compra
Escolhe as peças, abre o carrinho, informa pagamento, nome e observação e toca em **Enviar pelo WhatsApp**. A mensagem abre pronta e ela precisa confirmar o envio. Não há pagamento online nem controle de estoque: confirme disponibilidade e valor na conversa.

## Ícone do botão flutuante
Coloque o ícone oficial como `public/whatsapp.png` e rode `make up`. Sem o arquivo, aparece um balão de conversa. O botão só aparece com o número cadastrado.

## Comandos
| Comando | Função |
|---|---|
| `make up` | constrói e sobe |
| `make down` | para, mantendo os dados |
| `make status` | situação dos serviços |
| `make logs` | registros (Ctrl+C sai) |
| `make backup` | copia banco e fotos para `backups/` (a loja para por instantes) |

**Nunca use `docker compose down -v`: apaga o banco e as fotos.** Guarde cópias dos backups fora do servidor.

### Restaurar um backup
Troque `DATA` pelo nome da pasta. Os dados atuais serão sobrescritos.
```bash
docker compose stop loja
docker compose cp backups/DATA/. loja:/data
docker compose run --rm --user root loja chown -R node:node /data
docker compose start loja
```

## Atualizar o sistema
Faça `make backup`, substitua os arquivos (mantenha `.env`, `public/whatsapp.png` e `backups/`) e rode `make up`.

## Problemas comuns
- **Site não abre:** veja `make status` e `make logs`; confira o domínio e as portas 80/443.
- **"O catálogo foi alterado em outro aparelho":** a página recarrega; refaça a última mudança. Edite em um aparelho por vez.
- **Mudança não aparece:** recarregue a página da loja.
- **Aviso de boas-vindas não aparece:** ele surge uma vez por aba; abra uma aba nova.

## Tecnologias e arquivos
HTML, CSS e JavaScript puros; Node.js 24; SQLite; Docker Compose; Caddy (HTTPS).

```
public/index.html   loja e painel
public/style.css    visual
public/app.js       funções da loja e do painel
server.js           API, banco e fotos
Dockerfile, docker-compose.yml, Makefile, .env.example
```
