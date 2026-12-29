# Changelog

## 0.7.0

### Novidades

- **Desfazer**: depois de atualizar o progresso, um clique volta para o capítulo anterior, sem abrir o Auri. Se o progresso mudou nesse meio-tempo, nada é desfeito.
- **Próximo capítulo**: **Salvar e ir para o N** registra o capítulo da página e abre o seguinte; em dia, aparece **Ir para o capítulo N**. Vale para as obras com lista de capítulos verificada no Auri.
- **Alt+A** abre a extensão. O atalho pode ser trocado na página de atalhos do navegador.
- Os botões novos aparecem com o Auri Desktop 1.19 ou mais recente (Auri Protocol 0.4.0).

## 0.6.0

### Novidades

- No Chrome e no Brave, a extensão se atualiza sozinha: quando o Auri Desktop troca os arquivos da pasta, o próximo clique no ícone recarrega a extensão, sem passar pela página de extensões.

## 0.5.1

### Correções

- A barra de rolagem do popup ficou fina, nas cores da extensão, e não passa mais ao lado do cabeçalho: o cabeçalho fica fixo e só o conteúdo rola.

## 0.5.0

### Novidades

- Na página de uma obra da ToonLivre, o botão **Enviar capítulos ao Auri** manda para o Desktop a lista de capítulos publicada. A extensão relê, na própria aba e com a sua sessão, a lista que a página já carrega. Por isso funciona também em obras que a ToonLivre só mostra com login, onde a verificação do Desktop não chega. O Desktop confere se a página é a fonte acompanhada daquela obra, monta os endereços dos capítulos e responde quantos há pra ler.
- O botão só aparece com o Auri Desktop 1.17 ou mais recente, que anuncia `chapters.report`. Outros sites, incluindo a LycanToons, não têm esse recurso.

### Melhorias técnicas

- Usa Auri Protocol 0.3.0, com o método opcional `chapters.report` no wire v1. As permissões `activeTab`, `scripting` e `nativeMessaging` são as mesmas.

## 0.4.0

### Novidades

- O popup foi redesenhado com 400 px de largura. O cartão de leitura mostra lado a lado o capítulo salvo na biblioteca e o detectado na página, com uma indicação de como eles se relacionam.
- O título da obra, o estado de leitura e a fonte ganharam posições distintas. A ação principal recebe destaque conforme o contexto da página.
- O cabeçalho combina texto e ícone para indicar a conexão com o Desktop. O cartão acompanha a atualização de progresso até a confirmação na biblioteca.
- Mensagens de erro e desconexão apresentam a orientação correspondente. Quando há várias obras possíveis, a lista mostra o título e o capítulo de cada candidata.

### Melhorias técnicas

- A refatoração do popup em React separa os componentes visuais da lógica de leitura. Hooks dedicados gerenciam a sessão, as ações pendentes e o feedback.
- Os estilos compartilham cores, tipografia, espaçamentos e estados dos controles.
- Títulos e fontes longos podem ocupar várias linhas. A interface se adapta a larguras menores e mantém os controles acessíveis por teclado e rolagem.

## 0.3.2

- Detecta o capítulo nas URLs de leitura do ToonLivre e consulta o título da aba quando `og:title` traz apenas o nome da obra.
- Usa Auri Protocol 0.2.1 com Zod 4.6.6. O protocolo wire v1 e as permissões `activeTab`, `scripting` e `nativeMessaging` são os mesmos.

## 0.3.1

- Confirma o progresso com uma releitura do Auri e diferencia atualização recusada de entrega incerta.
- Bloqueia alterações para correspondências fracas e preserva a leitura em versões anteriores do Desktop.
- Melhora o feedback de validação e os anúncios de progresso para tecnologias assistivas.

## 0.3.0

- Adiciona a consulta de contexto de leitura com o Auri Desktop 1.14.
- Permite continuar pela última página conhecida e atualizar o capítulo pelo navegador.
- Preserva o fallback para versões anteriores do Desktop, as três variantes de distribuição e os idiomas English e Português (Brasil).
