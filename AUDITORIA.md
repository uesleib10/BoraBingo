# Revisão técnica do simulador de bingo

Revisão concluída em 20/12/2026, às 17:19 UTC.

**Resultado:** os testes descritos abaixo passaram após as correções. Foram simuladas **10.000 partidas completas**, com **750.000 bolas sorteadas**, sem número repetido dentro de uma partida e sem números fora do intervalo de 1 a 75.

## Aleatoriedade e repetição

- O sorteio passou a usar a API estabelecida `crypto.getRandomValues()` da plataforma, em lugar de `Math.random()`.
- Antes de cada sorteio, o programa valida o histórico e monta a lista dos números ainda disponíveis.
- O índice é escolhido com amostragem por rejeição: somente uma faixa de valores divisível pela quantidade de bolas disponíveis é aceita. Isso evita favorecer posições ao aplicar o resto da divisão.
- Sob a distribuição uniforme fornecida pela plataforma, cada uma das `N` bolas restantes tem probabilidade de `1/N` de ser escolhida. Depois de sorteada, a bola deixa de fazer parte da lista disponível.
- Ao completar 75 bolas, o botão é desativado e a função de sorteio devolve `null` sem alterar o histórico.
- A animação e o som não determinam o número. O resultado é escolhido no fim da animação de 2,5 segundos; a preferência de reduzir movimentos mantém o tempo de 0,25 segundo.
- Se a fonte segura falhar ou não existir, o jogo bloqueia o sorteio. Não há retorno silencioso para `Math.random()`.

Referência da API utilizada: [MDN — Crypto.getRandomValues](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues).

## Correções e proteções acrescentadas

1. Histórico inválido, repetido, fora do intervalo ou malformado deixa de ser descartado silenciosamente. Uma nova partida precisa ser confirmada antes de voltar a sortear.
2. Uma falha do gerador não consome uma bola e não deixa a máquina presa girando.
3. Falhas de salvamento passam a exibir um aviso; a partida em memória continua funcionando.
4. Falhas nos serviços opcionais de voz e animação deixam de interromper a inicialização ou a atualização dos números sorteados.
5. O histórico não pode ser aberto no meio do sorteio, evitando uma lista que fique desatualizada durante a animação.
6. Alterações detectadas no histórico salvo por outra aba cancelam o sorteio pendente e pausam a aba antiga. Há verificações antes de sortear, confirmar o resultado e salvar preferências.
7. Cliques rápidos, tecla Espaço repetida e diálogos abertos não podem iniciar sorteios simultâneos.

## Verificações executadas

| Grupo | Resultado |
| --- | --- |
| Partidas completas com WebCrypto | 10.000 concluídas, 750.000 bolas, nenhuma repetição por partida |
| Validação do núcleo | 783.180 verificações aprovadas |
| Posições possíveis em listas de 1 a 75 bolas | 2.850 casos aprovados |
| Rejeição da faixa que causaria viés de módulo | 68 tamanhos de lista exercitados com valores de fronteira |
| Integração do HTML e JavaScript | 26 cenários aprovados |
| Sequência animada das cinco bolas | Entrada, deslizamento, reutilização, saída, reinício, restauração e redução de movimentos aprovados |
| Seleção de voz | Prioridade de idioma, vozes naturais, alternativa local e ausência de voz aprovadas |
| Sintaxe do JavaScript e referências a elementos | Aprovadas |

Os cenários de integração incluíram: cliques rápidos, Espaço pressionado repetidamente, bloqueio durante os 2,5 segundos, partida completa, restauração parcial e completa, histórico corrompido, falha de leitura/gravação, indisponibilidade e falha da fonte aleatória, erros de voz e animação, cancelamento e confirmação de nova partida, alteração em outra aba, configurações e redução de movimentos.

As frequências exploratórias da primeira bola nas 10.000 partidas ficaram entre 107 e 162 ocorrências por número, com média esperada de aproximadamente 133,33. Essas frequências **não constituem prova de aleatoriedade**; a seleção justa depende da fonte da plataforma e da regra de seleção descrita acima.

## Ambiente e limites

- O mesmo código da aplicação foi executado em Node.js v24.21.0, usando WebCrypto. As simulações não foram cliques em um navegador real.
- Os testes de integração usaram o HTML real com LinkeDOM 0.18.15 e relógio simulado. A dependência fica apenas no ambiente de teste; o site continua sem instalação ou dependências externas para jogar.
- A revisão não incluiu inspeção visual, audição ou teste de renderização em navegadores e aparelhos reais. O navegador integrado deste ambiente bloqueou a abertura de arquivos locais.
- Uma bateria de testes não garante ausência absoluta de bugs e não é uma certificação independente de sorteios.
- A proteção entre abas detecta alterações de armazenamento; não equivale a um servidor central ou a uma transação entre dispositivos. Cada partida deve ser conduzida em uma única aba.
- O jogo é local: quem controla os arquivos ou as ferramentas do navegador pode alterá-lo. Esta revisão não fornece um mecanismo público de verificação contra adulteração.
- Uma falha de armazenamento, encerramento da aba ou perda de energia pode impedir a recuperação da partida. O site avisa quando detecta falha ao salvar.

## Identificação do código revisado

SHA-256 de `app.js`:

```text
21fc09690562c6f984e2331deeb9b2d85a7a322b9499a47f2071eb100e40e881
```

O identificador serve para conferir se o arquivo é a versão revisada, e não como certificado externo.


## Atualização: cartelas para impressão

O gerador de cartelas foi acrescentado depois da revisão inicial, mantendo o sorteio de 75 bolas. Não há monitoramento de vencedores.

- 10 grupos de testes adicionais passaram: 10.000 cartelas em lotes com registro persistido, faixas BINGO, centro livre, rejeição de combinações reordenadas, 15 mais 15 após recarga e sorteio, nova partida, falha de armazenamento, registro inválido, cliques simultâneos, alteração externa e indisponibilidade da biblioteca PDF.
- PDFs de 1, 4, 5 e 15 cartelas foram lidos com PDF.js: páginas A4, quatro cartelas por folha e números/textos idênticos aos dados gerados.
- Um lote de 500 cartelas gerou 125 páginas A4, em aproximadamente 4,7 segundos neste ambiente.
- A primeira e a última folha de um PDF de 15 cartelas foram renderizadas com Poppler e inspecionadas visualmente, com quatro e três cartelas respectivamente, sem sobreposição ou corte dos números.
- Os arquivos efetivamente entregues para o navegador também foram carregados juntos em um contexto JavaScript de teste e geraram um PDF sem servidor ou recursos externos.
- Os 26 testes de integração do jogo continuam aprovados. A conferência visual do novo diálogo e o acionamento do download em um navegador real continuam fora do escopo verificado neste ambiente.
- O registro de combinações precisa ser salvo antes de liberar um novo PDF. A proteção vale para a partida mantida neste navegador e deve ser conduzida em uma única aba. Não é um registro central entre dispositivos, e cartelas diferentes podem empatar.

SHA-256 de print-cards.js: d7b4b6875c066fe5ba9d574c728303de9fa65652aec3ed4049a85370f3040b3d

SHA-256 de print-art.js: f42c1820f5e1586dae51e964f957e962c4a90182a27476fb492dc2beea3723c6


## Auditoria final da unicidade das cartelas

Revisão específica da geração, reserva, persistência e exportação das cartelas do Bora Bingo.

### Resultado

- **100.000 cartelas**, em **10 partidas simuladas** de até 10.000 cartelas, distribuídas em **590 lotes** com tamanhos variados e serialização do registro entre lotes.
- **0 combinações repetidas dentro da mesma partida** e **0 cartelas inválidas**.
- Nove testes de regressão da preservação do registro e do controle de abas aprovados, além dos dez grupos do gerador/PDF e dos 26 cenários do jogo.
- O bloqueio entre contextos foi exercitado também com o LockManager nativo do Node.js. Isso verifica a integração com a API real de locks em ambiente DOM simulado; não substitui um teste de abas reais no navegador.
- Os números e as letras extraídos dos PDFs de 1, 4, 5 e 15 cartelas continuaram idênticos aos dados gerados, com quatro cartelas por folha A4.

### Verificações da regra

Cada cartela possui 24 números distintos, todos entre 1 e 75, distribuídos nas faixas B/I/N/G/O, e um centro livre. A chave de unicidade é calculada a partir dos 24 números ordenados, excluindo o centro. Assim, a mesma combinação com posições trocadas também é rejeitada. O teste forçou esse caso antes de permitir um candidato novo.

Um lote é comparado tanto com o registro das cartelas anteriores quanto com as já escolhidas no próprio lote. A geração só altera o registro ao terminar o lote completo; falhas do gerador ou da criação do PDF não liberam reservas parciais. O PDF só fica disponível depois que o registro é salvo com sucesso.

O gerador não consulta as bolas que já saíram. Gerar cartelas durante a rodada não altera o histórico do sorteio nem escolhe números com base nesse histórico.

### Problemas encontrados e corrigidos

1. **Componente de cartelas temporariamente indisponível:** antes, salvar um sorteio ou uma preferência nessa condição podia eliminar o campo das cartelas emitidas. O campo agora é preservado independentemente do carregamento do componente. Depois de recarregar normalmente, as combinações antigas continuam reservadas. Uma nova partida confirmada ainda limpa o registro de propósito.
2. **Falha na leitura inicial, seguida de gravação disponível:** antes, o estado vazio da aba podia sobrescrever um registro que não havia sido recuperado. Agora a aba não grava enquanto não tiver uma base de armazenamento recuperada; a partida em memória continua conforme o aviso existente.
3. **Duas abas como escritoras simultâneas:** verificar o armazenamento antes de escrever não constituía uma exclusão mútua. Quando Web Locks está disponível, a aba obtém uma posse exclusiva durante sua vida útil, cobrindo também sorteios, preferências e reinícios. As outras abas não podem gerar ou salvar dados. A proteção é liberada ao sair e readquirida ao restaurar uma página do cache de navegação.

Referência da API de coordenação utilizada: [MDN — Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API).

### Limites da conclusão

Os testes automatizados não são uma certificação independente nem uma promessa de ausência absoluta de bugs. O controle vale para a partida registrada neste navegador. Sem Web Locks, ou se o navegador recusar esse recurso, a aplicação mantém as verificações de armazenamento e o uso em uma única aba continua necessário. Não há coordenação entre dispositivos, navegadores ou versões antigas do site ainda abertas; atualize as abas para usar a revisão atual.

Apagar os dados do navegador, trocar de navegador ou confirmar uma nova partida encerra o alcance do registro anterior. Baixar novamente ou reimprimir um PDF existente reproduz as mesmas cartelas; não é uma geração de novas combinações. Cartelas diferentes podem empatar conforme o padrão de vitória combinado.

SHA-256 do módulo de cartelas, revisado sem necessidade de alterar sua regra: d7b4b6875c066fe5ba9d574c728303de9fa65652aec3ed4049a85370f3040b3d

SHA-256 do app com as correções desta revisão: 21fc09690562c6f984e2331deeb9b2d85a7a322b9499a47f2071eb100e40e881


## Ajuste de responsividade para smartphones

- Regras de largura consolidadas para evitar sobreposição de ajustes antigos.
- Navegação em menu nas telas de até 720 pixels, com rótulos visíveis e controles de pelo menos 44 pixels para toque.
- Máquina e bola sorteada em colunas separadas no smartphone. As cinco bolas recentes continuam centralizadas em uma linha.
- Modais com altura limitada à área dinâmica da tela, rolagem interna, tratamento de margens seguras e campo de quantidade compatível com teclado móvel.
- Em telas baixas na horizontal e com largura suficiente, máquina e controles ficam lado a lado.
- Menu com indicação de aberto/fechado para leitores de tela, fechamento por seleção, clique externo ou Escape e ajuste ao voltar ao layout maior.

Validação: 21 verificações de DOM, cascata CSS e orçamento de largura aprovadas. Foram contemplados 18 tamanhos, de 280 a 1920 pixels, incluindo 320/360/375/390/414/430 pixels e cenários na horizontal. Os 26 testes de integração do jogo e os dez grupos de testes das cartelas/PDF continuam aprovados.

As verificações de largura são analíticas e baseadas nas regras CSS. Não houve emulação/renderização em navegador real nem teste em aparelho físico neste ambiente; permanece necessária a conferência visual do endereço publicado em smartphones reais.
