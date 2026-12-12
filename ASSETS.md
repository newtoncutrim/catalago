# Identidade visual e imagens

A vitrine usa amarelo `#F3D34A`, preto `#23231F` e fundo claro `#FAF9F6`. O monograma vetorial `public/assets/bv-monograma.svg` é uma adaptação para a web, inspirada na referência BV enviada pela loja. O texto da marca continua configurável pelo painel.

As fontes DM Sans e Cormorant Garamond estão em `public/assets/`, com suas licenças OFL nos arquivos `dm-sans-license.txt` e `cormorant-license.txt`. Não há requisições externas para fontes ou fotos durante a navegação.

O favicon tem o monograma BV preto sobre amarelo: `public/assets/favicon.svg`, com versão compatível `public/favicon.ico` em 16, 32, 48 e 64 pixels. O ícone para atalhos no iPhone/iPad fica em `public/assets/apple-touch-icon.png` (180 pixels). Os formatos rasterizados são derivados do SVG.

## Foto da campanha

Arquivo final: `public/assets/campanha-bela-vitta.png`.

Criada com a ferramenta integrada de geração de imagens (skill `imagegen`). É uma imagem de inspiração para a marca, sem vínculo com um produto específico do catálogo.

Prompt utilizado:

> Use case: photorealistic-natural. Asset type: editorial photograph for the homepage hero of Brazilian fashion boutique Bela Vitta Store. Create a highly polished fashion editorial photograph, portrait composition 4:5. A stylish adult Brazilian woman with medium tan skin and dark hair in a loose bun, wearing an elegant flowing black sleeveless linen maxi dress, small gold earrings, holding a woven straw handbag, looking naturally off camera. She stands in sunlight in a minimalist warm ivory plaster architectural setting, subtle curved arch and hard natural afternoon shadows, a small olive branch in the background. Frame full length, generous breathing space above her head, dress and accessories fully visible. Refined quiet luxury fashion photography, authentic skin and linen texture, warm analog film aesthetic, cream, black, golden yellow accents. This is an inspirational brand campaign, not a literal product photo. No typography, no logos, no graphics, no watermark. Save a high quality photographic image.

## Fotos ilustrativas do catálogo de teste

Os arquivos `public/assets/exemplo-*.jpg` vieram do Unsplash. Servem apenas para visualizar o layout com os produtos de demonstração. O site mostra a identificação **Foto ilustrativa** e não altera as fotos salvas no banco. A substituição visual só ocorre quando todas as fotos do produto são os SVGs originais com o texto `foto de teste`; fotos cadastradas no painel aparecem normalmente.

Fontes dos arquivos (consulte também a [licença do Unsplash](https://unsplash.com/license)):

| Arquivo | Fonte |
|---|---|
| exemplo-vestido.jpg | https://images.unsplash.com/photo-1515372039744-b8f02a3ae446 |
| exemplo-blusa.jpg | https://images.unsplash.com/photo-1551803091-e20673f15770 |
| exemplo-jeans.jpg | https://images.unsplash.com/photo-1541099649105-f69ad21f3246 |
| exemplo-saia.jpg | https://images.unsplash.com/photo-1583496661160-fb5886a0aaaa |
| exemplo-linho.jpg | https://images.unsplash.com/photo-1594633312681-425c7b97ccd1 |
| exemplo-camisa.jpg | https://images.unsplash.com/photo-1598554747436-c9293d6a588f |
| exemplo-short.jpg | https://images.unsplash.com/photo-1591195853828-11db59a44f6b |
| exemplo-macacao.jpg | https://images.unsplash.com/photo-1595777457583-95e059d581b8 |
| exemplo-body.jpg | https://images.unsplash.com/photo-1503342217505-b0a15ec3261c |
| exemplo-jaqueta.jpg | https://images.unsplash.com/photo-1543076447-215ad9ba6923 |

Para colocar o catálogo real, cadastre os produtos e as fotos pelo painel e remova os produtos de teste conforme o README. A imagem de campanha pode ser substituída por uma foto da própria loja no mesmo caminho.
