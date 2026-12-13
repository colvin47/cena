# Arquitetura e direção visual do CENA

## Arquitetura
- Frontend: React 19 + Vite + TypeScript em `client/`.
- Backend: Express + tRPC em `server/`, com Drizzle/MySQL para dados estruturados.
- Aplicativo móvel: Expo/React Native em `mobile/`, consumindo a mesma API.
- Assets e mídia: `client/public/assets/` e storage de objetos no backend.
- Rotas públicas: `public/manus-routes.json`.
- Execução local/Preview: processo Node em `server/_core/index.ts`, porta definida por `PORT`.

## Direção visual

### Movimento
Editorial urbano brasileiro com energia de cartaz de show, combinado a uma camada de produto digital calma e legível.

### Princípios
1. Descoberta primeiro: a tela deve convidar a explorar cena, agenda e cidade.
2. Contraste humano: fundos escuros e áreas claras alternadas para separar atmosfera de utilidade.
3. Densidade controlada: cards e listas com ritmo editorial, sem parecer painel administrativo.
4. Confiança local: linguagem direta, dados de lugar e data visíveis, sem promessas genéricas.

### Cor
Preto azulado e off-white sustentam a leitura; amarelo-lima é a assinatura energética do CENA, usado em ações e marcadores; rosa coral entra como acento cultural em destaques, não como decoração indiscriminada.

### Layout
Composição assimétrica de editorial: hero com mensagem forte e visual de crowd, seções de agenda em trilhos horizontais, mapa e descoberta em blocos de tamanhos diferentes. Evitar centralizar tudo em uma grade uniforme.

### Assinaturas
- Tarjas e etiquetas em caixa alta para cidade, data e categoria.
- Bordas arredondadas generosas em superfícies funcionais, contrapostas a títulos grandes e compactos.
- Indicadores de localização e ondas sonoras como vocabulário visual recorrente.

### Interação e animação
Hover com elevação curta e troca de cor; filtros com resposta imediata; carrosséis com arraste natural; transições de página discretas, sem atrasar a descoberta.

### Tipografia
Usar a família sans-serif disponível no projeto para textos utilitários e títulos pesados em caixa alta/compactos. Hierarquia: display para o manifesto, título editorial para seções, corpo curto e tags para metadados.

### Essência da marca
A agenda viva das cenas culturais brasileiras, para quem quer descobrir o que acontece perto e participar de verdade. Personalidade: local, elétrica, acolhedora.

### Voz
Direta, calorosa e situada. Exemplos: “O que tá acontecendo por perto?” e “Encontre sua próxima cena.”

### Wordmark
O logotipo CENA deve funcionar como assinatura curta, com o recorte visual já presente nos assets do projeto; não substituir por texto genérico em fonte padrão.

### Cor proprietária
Amarelo-lima CENA, reservado para CTA primário, estados ativos e pequenos sinais de descoberta.
