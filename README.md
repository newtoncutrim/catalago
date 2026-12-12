# Bela Vitta Store

Catálogo online com carrinho e pedido pelo WhatsApp, com painel para administrar a loja.

A vitrine tem identidade em amarelo e preto, monograma BV, navegação por categorias, busca, sacola lateral e apresentação da marca. Ela se adapta ao computador e ao celular. A foto de abertura é uma campanha ilustrativa; os produtos de teste exibem fotos identificadas como ilustrativas. Fotos cadastradas pelo painel são preservadas. Os arquivos e as fontes visuais estão documentados em [ASSETS.md](ASSETS.md).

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

### Rodar localmente no Windows

Precisa apenas do **Node.js 24**. O SQLite já vem no Node.js e não há pacotes npm para instalar.

No PowerShell, dentro da pasta do projeto, rode:

```powershell
.\iniciar-local.cmd
```

Abra a loja em `http://localhost:3000` e o painel em `http://localhost:3000/admin`. A senha do painel é a `ADMIN_SENHA` do `.env`. O comando cria o `.env` a partir do exemplo se ele não existir e salva o banco e as fotos em `data/`, que fica fora do Git. Para parar, pressione **Ctrl+C** no terminal.

Essa execução usa HTTP local e dispensa Docker, Caddy e make. Para rodar os testes, use `node --test`.

## Primeiros passos no painel
1. Em **Loja e contato**, coloque título, frase, WhatsApp (55 + DDD + número, só dígitos), endereço, horário, pagamento e Instagram. Toque em **Salvar loja**.
2. Em **Produtos**, marque as peças de teste (**Selecionar todos**, antes de cadastrar as suas) e toque em **Excluir selecionados**.
3. Em **Categorias**, confira as categorias e crie outras se precisar. Em **Produtos**, cadastre as peças escolhendo uma categoria.
4. Faça um pedido de teste pelo celular.

## Seções do painel
**Produtos:** nome, categoria obrigatória, descrição, preço, preço antigo, etiqueta "Últimas peças" e até 4 fotos (JPG, PNG ou WebP). Use **Editar** ou **Remover** na lista. Ao editar, fotos novas substituem todas as antigas.

Em **Gerenciar produtos**, marque vários produtos ou use **Selecionar todos** e depois **Excluir selecionados**. Confira a quantidade e confirme a exclusão. **Desmarcar todos** limpa a seleção.

**Categorias:** a loja começa com Roupas (Masculino e Feminino), Calçados, Acessórios, Perfumes e Relógios. Adicione, edite ou exclua categorias; o campo **Categoria principal** permite criar subcategorias. Ao excluir uma categoria, suas subcategorias também são excluídas. Se houver produtos, escolha outra categoria para recebê-los; os produtos são preservados. Nomes repetidos dentro da mesma categoria principal não são permitidos.

Na página principal, escolha **Categoria** para exibir apenas os produtos desse grupo. Selecionar uma categoria principal também mostra os produtos das suas subcategorias. A barra **Pesquisar no catálogo** busca por nome, descrição e categoria enquanto você digita, sem diferenciar maiúsculas ou acentos. Em **Ordenar por**, escolha **Menor preço**, **Maior preço** ou **Ordem padrão**. A ordenação considera o preço exibido, incluindo promoções, e funciona com a busca e a categoria. A busca respeita a categoria selecionada; **Limpar** apaga a pesquisa mantendo a categoria, e **Todas as categorias** permite pesquisar na loja inteira.

Todos os produtos precisam de uma categoria válida. Produtos de instalações antigas sem classificação são migrados para **Roupas**; ajuste a categoria pelo painel quando necessário. Para classificar vários de uma vez, marque os produtos, escolha **Categoria para os produtos selecionados** e toque em **Mover selecionados para categoria**.

**Promoções**
- Desconto na loja toda: calculado sobre o preço normal; 0 desliga. Não soma com a oferta da peça (vale o menor preço).
- Desconto à vista e por quantidade (padrão: 5% e 10% a partir de 4 peças). Não somam entre si, vale o maior. Aplicam-se no carrinho, inclusive sobre peças em promoção.
- Em vários produtos: marque as peças na lista de Produtos e aplique ou tire a oferta. Para excluir em lote, use **Excluir selecionados** em Produtos.

**Mensagem de boas-vindas:** liga ou desliga a janela e muda título, mensagem e botão. Mensagem em branco usa o texto automático dos descontos. Texto próprio não altera o cálculo.

**Loja e contato:** dados do topo, do rodapé e o número que recebe pedidos e dúvidas. Importar um catálogo antigo substitui os produtos atuais. Para arquivos sem categorias, escolha a categoria de destino no campo acima da importação.

## Como a cliente compra
Escolhe as peças, abre o carrinho, informa pagamento, nome e observação e toca em **Enviar pelo WhatsApp**. A mensagem abre pronta e ela precisa confirmar o envio. A página de cada produto mostra a galeria, a quantidade desejada e a descrição abaixo. No painel, o campo **Disponibilidade** permite marcar **Em estoque** ou **Esgotado**; produtos antigos começam disponíveis. Produtos esgotados não podem ser adicionados ao carrinho. O carrinho é mantido na mesma aba ao navegar entre páginas. Não há pagamento online nem baixa automática de estoque: confirme disponibilidade e valor na conversa.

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

Para rodar os testes da API e da migração com Node.js 24: `node --test`. Eles usam bancos temporários, sem alterar os dados da loja.

```
public/index.html   loja e painel
public/style.css    visual
public/app.js       funções da loja e do painel
public/assets/     monograma, foto de campanha, exemplos e fontes locais
server.js           API, banco e fotos
Dockerfile, docker-compose.yml, Makefile, .env.example
```

O botão **Carrinho** fica no canto superior direito e mostra o total de peças. Ao adicionar um produto, uma notificação confirma a inclusão. O carrinho abre pela lateral; feche pelo botão ×, por **Continuar comprando**, pela tecla Esc ou clicando fora do painel. É possível alterar quantidades e remover produtos. As notificações usam Toastify 1.12.0, incluído em `public/vendor/` com sua licença MIT.
