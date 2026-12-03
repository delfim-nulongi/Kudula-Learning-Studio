# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: golden-path-g9.spec.ts >> Quality Gate G9 — Golden Path E2E >> 3. Learning Studio: RAG comparativo via SSE com verificacao estrita de Citation Precision
- Location: tests/e2e/golden-path-g9.spec.ts:355:3

# Error details

```
Error: expect(received).toBeTruthy()

Received: undefined
```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - generic [ref=f1e3]:
    - complementary "Barra lateral de navegação" [ref=f1e4]:
      - button "Ir para o início da Kudula" [ref=f1e6] [cursor=pointer]:
        - img "Emblema Kudula" [ref=f1e9]
      - navigation "Navegação principal" [ref=f1e10]:
        - button "Início" [ref=f1e11] [cursor=pointer]
        - button "Biblioteca" [ref=f1e18] [cursor=pointer]
        - button "Importar" [ref=f1e24] [cursor=pointer]
        - button "Estúdio" [ref=f1e31] [cursor=pointer]
        - button "Cursos" [ref=f1e39] [cursor=pointer]
        - button "Prática" [ref=f1e46] [cursor=pointer]
        - button "Carreira" [ref=f1e54] [cursor=pointer]
      - generic [ref=f1e61]:
        - button "Definições" [ref=f1e62] [cursor=pointer]
        - generic [ref=f1e67]:
          - button "Expandir menu" [ref=f1e68] [cursor=pointer]
          - button "EG" [ref=f1e71] [cursor=pointer]
    - generic [ref=f1e73]:
      - banner [ref=f1e74]:
        - generic [ref=f1e75]:
          - navigation "Navegação principal" [ref=f1e76]:
            - generic [ref=f1e77]: Kudula Workspace
            - generic [ref=f1e78]: /
            - heading "Início" [level=1]
          - generic [ref=f1e79]: ISPTEC
          - button "Meu Workspace" [ref=f1e86] [cursor=pointer]
        - generic [ref=f1e90]:
          - button "Importar Fonte" [ref=f1e91] [cursor=pointer]
          - 'button "Seleccionar idioma: Português (AO)" [ref=f1e97] [cursor=pointer]':
            - generic [ref=f1e101]: PT-AO
          - button "Claro" [ref=f1e105] [cursor=pointer]
          - button "O Meu Passe Kudu" [ref=f1e117] [cursor=pointer]
          - button "Tutor Kudu" [ref=f1e122] [cursor=pointer]
          - button "Menu da conta" [ref=f1e128] [cursor=pointer]:
            - generic [ref=f1e129]:
              - paragraph [ref=f1e130]: Estudante Golden Path
              - paragraph [ref=f1e131]: ISPTEC
            - generic [ref=f1e132]: EG
      - generic [ref=f1e133]:
        - main [ref=f1e134]:
          - generic [ref=f1e136]:
            - generic [ref=f1e137]:
              - generic [ref=f1e138]:
                - generic [ref=f1e139]:
                  - generic [ref=f1e140]: ESPAÇO DE TRABALHO ACTIVO · Meu Workspace
                  - heading "Boa noite, Estudante Golden Path" [level=1] [ref=f1e143]
                  - paragraph [ref=f1e144]:
                    - text: Quinta-feira, 3 de dezembro de 2026 ·
                    - strong [ref=f1e145]: ISPTEC
                - generic [ref=f1e146]:
                  - generic [ref=f1e152]:
                    - paragraph [ref=f1e153]: Fontes na Biblioteca
                    - paragraph [ref=f1e154]: 0 documentos
                  - generic [ref=f1e159]:
                    - paragraph [ref=f1e160]: Leitura Média
                    - paragraph [ref=f1e161]: 0% concluído
                  - generic [ref=f1e168]:
                    - paragraph [ref=f1e169]: Texto Indexado
                    - paragraph [ref=f1e170]: 0 palavras
              - generic [ref=f1e171]:
                - generic [ref=f1e172]:
                  - generic [ref=f1e173]:
                    - generic [ref=f1e174]: TUTOR KUDU · COPILOTO
                    - generic [ref=f1e178]: CORE F1
                  - heading "Comece a construir a sua biblioteca" [level=2] [ref=f1e179]
                  - paragraph [ref=f1e180]: Importe o seu primeiro ficheiro PDF ou apontamento TXT. A Kudula extrai o texto, guarda na sua conta e permite recuperar em qualquer sessão.
                - generic [ref=f1e181]:
                  - generic [ref=f1e182]: Pronto a importar
                  - button "Importar PDF/TXT" [ref=f1e186] [cursor=pointer]
            - generic [ref=f1e190]:
              - generic [ref=f1e191]:
                - generic [ref=f1e192]:
                  - generic [ref=f1e193]: Perfil Dinâmico de Aprendizagem · KUI
                  - heading "Calibrado para aprender com Leitura Estruturada" [level=2] [ref=f1e198]
                  - paragraph [ref=f1e199]: O Tutor Kudu combina rigor académico, citações verificadas das tuas fontes e explicações ajustadas ao teu estilo.
                - button "Transparência & Privacidade" [ref=f1e200] [cursor=pointer]
              - generic [ref=f1e202]:
                - generic [ref=f1e203]:
                  - generic [ref=f1e204]:
                    - generic [ref=f1e205]: Estilo Calibrado
                    - generic [ref=f1e206]: Declarado
                  - generic [ref=f1e207]:
                    - generic [ref=f1e208]: Leitura Estruturada
                    - generic [ref=f1e209]: Mapas & Diagramas
                    - generic [ref=f1e210]: Exemplos Práticos
                  - paragraph [ref=f1e211]: "Calibração de ritmo: equilíbrio entre clareza e profundidade, em ritmo constante e progressivo."
                - generic [ref=f1e212]:
                  - generic [ref=f1e213]:
                    - generic [ref=f1e214]:
                      - generic [ref=f1e215]: Inteligências Múltiplas
                      - generic [ref=f1e224]: ~40s
                    - paragraph [ref=f1e225]: Mapeia rapidamente que tipos de explicação e analogia funcionam melhor para ti.
                  - button "Explorar agora (40s)" [ref=f1e226] [cursor=pointer]
                - generic [ref=f1e229]:
                  - generic [ref=f1e230]:
                    - generic [ref=f1e231]:
                      - generic [ref=f1e232]: Interesses (RIASEC)
                      - generic [ref=f1e236]: ~30s
                    - paragraph [ref=f1e237]: Descobre as áreas que mais te motivam para personalizar exemplos e percursos.
                  - button "Explorar agora (30s)" [ref=f1e238] [cursor=pointer]
              - generic [ref=f1e241]: Adaptação silenciosa preparada — o Tutor ajusta-se suavemente à medida que estudas.
            - generic [ref=f1e246]:
              - generic [ref=f1e247]:
                - generic [ref=f1e248]:
                  - generic [ref=f1e249]:
                    - paragraph [ref=f1e250]: MATRIZ DE CONHECIMENTO · COBERTURA DA BIBLIOTECA
                    - heading "Heptágono Cognitivo & Progresso por Disciplina" [level=2] [ref=f1e251]
                  - generic [ref=f1e252]: 0 fontes prontas
                - generic [ref=f1e253]:
                  - generic [ref=f1e254]: Projecção Multidimensional da Biblioteca
                  - generic [ref=f1e268]:
                    - generic [ref=f1e270]:
                      - generic [ref=f1e271]: Acervo Digital (PDF / TXT)
                      - generic [ref=f1e272]: 0 / 100
                    - generic [ref=f1e276]:
                      - generic [ref=f1e277]: Leitura Activa Iniciada
                      - generic [ref=f1e278]: 0 / 100
                    - generic [ref=f1e282]:
                      - generic [ref=f1e283]: Consistência de Estudo
                      - generic [ref=f1e284]: 15 / 100
                    - generic [ref=f1e288]:
                      - generic [ref=f1e289]: Organização por Disciplina
                      - generic [ref=f1e290]: 0 / 100
                    - generic [ref=f1e294]:
                      - generic [ref=f1e295]: Indexação de Conteúdos
                      - generic [ref=f1e296]: 0 / 100
                    - generic [ref=f1e300]:
                      - generic [ref=f1e301]: Prontidão de Revisão
                      - generic [ref=f1e302]: 10 / 100
              - generic [ref=f1e305]:
                - generic [ref=f1e306]:
                  - generic [ref=f1e307]:
                    - paragraph [ref=f1e309]: SMART LIBRARY · ESTADO DO ACERVO
                    - generic [ref=f1e312]:
                      - generic [ref=f1e313]: "0"
                      - generic [ref=f1e314]: fontes guardadas
                    - paragraph [ref=f1e315]: 0 PDF · 0 Texto (TXT) · 0 com erro
                  - generic [ref=f1e316]:
                    - generic [ref=f1e317]: Persistência de Sessão
                    - generic [ref=f1e318]: Activa · Privada
                - generic [ref=f1e319]:
                  - generic [ref=f1e320]:
                    - paragraph [ref=f1e321]: CONSISTÊNCIA SEMANAL
                    - generic [ref=f1e322]: Sessão Activa
                  - generic [ref=f1e323]:
                    - generic [ref=f1e324]:
                      - generic [ref=f1e325]: S
                      - generic [ref=f1e326]: –
                    - generic [ref=f1e327]:
                      - generic [ref=f1e328]: T
                      - generic [ref=f1e329]: –
                    - generic [ref=f1e330]:
                      - generic [ref=f1e331]: Q
                      - generic [ref=f1e332]: –
                    - generic [ref=f1e333]: Q
                    - generic [ref=f1e338]:
                      - generic [ref=f1e339]: S
                      - generic [ref=f1e340]: –
                    - generic [ref=f1e341]:
                      - generic [ref=f1e342]: S
                      - generic [ref=f1e343]: –
                    - generic [ref=f1e344]:
                      - generic [ref=f1e345]: D
                      - generic [ref=f1e346]: –
                  - generic [ref=f1e348]:
                    - text: "Perfil:"
                    - strong [ref=f1e349]: Universitário
            - generic [ref=f1e352]:
              - generic [ref=f1e353]:
                - heading "Matriz Tripartite de Acções Prioritárias" [level=2] [ref=f1e358]
                - generic [ref=f1e359]: Priorização baseada no estado real dos teus documentos
              - generic [ref=f1e360]:
                - generic [ref=f1e361]:
                  - generic [ref=f1e362]:
                    - generic [ref=f1e363]: • ACÇÕES IMEDIATAS
                    - generic [ref=f1e364]: Em dia
                  - generic [ref=f1e365]:
                    - generic [ref=f1e366]:
                      - paragraph [ref=f1e367]: Importar o primeiro PDF ou TXT
                      - paragraph [ref=f1e368]: Carregue um manual, artigo ou apontamento para activar a sua biblioteca pessoal.
                    - button "Importar Fonte" [ref=f1e370] [cursor=pointer]
                - generic [ref=f1e375]:
                  - generic [ref=f1e376]:
                    - generic [ref=f1e377]: • ACÇÕES NECESSÁRIAS
                    - generic [ref=f1e378]: Hoje
                  - generic [ref=f1e379]:
                    - generic [ref=f1e380]:
                      - paragraph [ref=f1e381]: Organizar a Smart Library
                      - paragraph [ref=f1e382]: Pesquise por texto integral, filtre por disciplina ou acompanhe o progresso de leitura dos seus documentos.
                    - button "Abrir Biblioteca" [ref=f1e384] [cursor=pointer]
                - generic [ref=f1e385]:
                  - generic [ref=f1e386]:
                    - generic [ref=f1e387]: • PERFIL & CONFIGURAÇÃO
                    - generic [ref=f1e388]: Opcional
                  - generic [ref=f1e389]:
                    - generic [ref=f1e390]:
                      - paragraph [ref=f1e391]: Configurações da Plataforma (SCR-94)
                      - paragraph [ref=f1e392]: Personalizar ambiente, perfil e idioma
                      - paragraph [ref=f1e393]: Ajuste o modo Canónico Claro / Obsidian Navy, a sua instituição ou exporte os dados da conta em JSON.
                    - button "Abrir Configurações" [ref=f1e395] [cursor=pointer]
            - generic [ref=f1e396]:
              - generic [ref=f1e398]:
                - paragraph [ref=f1e399]: ESPAÇOS DE ACÇÃO DIRECTA
                - heading "Núcleos de Aprendizagem Instrumental" [level=2] [ref=f1e400]
              - generic [ref=f1e401]:
                - button "Biblioteca Pessoal Consulta todos os teus PDFs e apontamentos TXT com pesquisa, filtros e progresso guardado. Abrir Biblioteca" [ref=f1e402] [cursor=pointer]:
                  - generic [ref=f1e403]:
                    - heading "Biblioteca Pessoal" [level=3] [ref=f1e407]
                    - paragraph [ref=f1e408]: Consulta todos os teus PDFs e apontamentos TXT com pesquisa, filtros e progresso guardado.
                  - generic [ref=f1e409]: Abrir Biblioteca
                - button "Importação PDF & TXT Carrega documentos académicos ou cola apontamentos com pipeline transparente de 6 etapas. Importar Fonte" [ref=f1e413] [cursor=pointer]:
                  - generic [ref=f1e414]:
                    - heading "Importação PDF & TXT" [level=3] [ref=f1e419]
                    - paragraph [ref=f1e420]: Carrega documentos académicos ou cola apontamentos com pipeline transparente de 6 etapas.
                  - generic [ref=f1e421]: Importar Fonte
                - button "Estúdio de Aprendizagem Área preparada para leitura concentrada, síntese e verificação de fontes do workspace. Abrir Estúdio" [ref=f1e425] [cursor=pointer]:
                  - generic [ref=f1e426]:
                    - heading "Estúdio de Aprendizagem" [level=3] [ref=f1e432]
                    - paragraph [ref=f1e433]: Área preparada para leitura concentrada, síntese e verificação de fontes do workspace.
                  - generic [ref=f1e434]: Abrir Estúdio
                - button "Configurações & Perfil Gere o teu perfil académico, alterna Light/Dark e exporta os teus dados com soberania. Gerir Conta" [ref=f1e438] [cursor=pointer]:
                  - generic [ref=f1e439]:
                    - heading "Configurações & Perfil" [level=3] [ref=f1e444]
                    - paragraph [ref=f1e445]: Gere o teu perfil académico, alterna Light/Dark e exporta os teus dados com soberania.
                  - generic [ref=f1e446]: Gerir Conta
            - generic [ref=f1e450]:
              - generic [ref=f1e451]:
                - generic [ref=f1e452]:
                  - paragraph [ref=f1e453]: ACERVO COGNITIVO ACTIVO
                  - heading "Os Teus Materiais em Estudo Activo" [level=2] [ref=f1e454]
                - generic [ref=f1e455]:
                  - generic [ref=f1e456]: 0 documentos
                  - button "Deslocar para a esquerda" [ref=f1e457] [cursor=pointer]
                  - button "Deslocar para a direita" [ref=f1e460] [cursor=pointer]
              - button [ref=f1e464] [cursor=pointer]:
                - paragraph [ref=f1e467]: Importar PDF ou TXT
                - paragraph [ref=f1e468]: Adiciona materiais à tua biblioteca pessoal
        - generic [ref=f1e469]:
          - button "Tutor Kudu" [ref=f1e470] [cursor=pointer]:
            - generic "KUDU — Mentor Silencioso. Kudu acompanha o estudo em modo silencioso." [ref=f1e472]:
              - img "KUDU — Mentor Silencioso" [ref=f1e475]
          - button "Abrir Quadro Visual Sincronizado" [ref=f1e476] [cursor=pointer]
      - contentinfo [ref=f1e480]:
        - generic [ref=f1e481]: Meu Workspace
        - generic [ref=f1e483]:
          - generic [ref=f1e484]: "Tema: Daylight"
          - button "Validador de Tema" [ref=f1e485] [cursor=pointer]
  - dialog "Bem-vindo ao Círculo de Membros Fundadores da Kudula" [ref=f1e489]:
    - generic [ref=f1e490]:
      - generic [ref=f1e491]:
        - generic [ref=f1e492]:
          - generic [ref=f1e493]: "Inscrição Confirmada • Passe Fundador #0033"
          - heading "Bem-vindo ao Círculo de Membros Fundadores da Kudula" [level=2] [ref=f1e496]
          - paragraph [ref=f1e497]: O teu Passe de Membro oficial já está activo. Partilha no WhatsApp ou convida colegas com o teu código exclusivo.
        - button "Fechar Passe Kudula" [ref=f1e498] [cursor=pointer]
      - generic [ref=f1e502]:
        - generic [ref=f1e503]: Passe Holográfico Bi-direccional (3D Interactivo)
        - button "Girar Cartão (Ver QR & Convites)" [ref=f1e508] [cursor=pointer]
      - button "Passe de Membro Kudula — clique para girar entre frente e verso" [ref=f1e513] [cursor=pointer]:
        - generic [ref=f1e515]:
          - generic [ref=f1e517]:
            - generic [ref=f1e519]:
              - img "Tutor KUDU" [ref=f1e521]
              - generic [ref=f1e522]:
                - generic [ref=f1e523]:
                  - generic [ref=f1e524]: KUDULA
                  - generic [ref=f1e525]: VIP FUNDADOR
                - paragraph [ref=f1e526]: LEARNING STUDIO · PASSE OFICIAL
            - generic [ref=f1e536]:
              - generic [ref=f1e537]: "MEMBRO FUNDADOR • #0033"
              - heading "Estudante Golden Path" [level=3] [ref=f1e540]
              - paragraph [ref=f1e541]: ISPTEC
              - paragraph [ref=f1e542]: “Estuda com o Tutor Kudu e citações verificadas directamente das tuas sebentas.”
            - generic [ref=f1e543]:
              - generic [ref=f1e544]:
                - paragraph [ref=f1e545]: N.º DE MEMBRO
                - paragraph [ref=f1e546]: "#0033"
              - generic [ref=f1e547]:
                - paragraph [ref=f1e548]: CÓDIGO CONVITE
                - paragraph [ref=f1e549]: KUDU-8KEH
              - generic [ref=f1e550]:
                - paragraph [ref=f1e551]: MEMBRO DESDE
                - paragraph [ref=f1e552]: 03/12/2026
          - generic [ref=f1e554]:
            - generic [ref=f1e555]:
              - generic [ref=f1e556]: "KUDULA VERIFIED PASS · #0033"
              - generic [ref=f1e557]: KUDU-8KEH
            - generic [ref=f1e558]:
              - generic [ref=f1e559]:
                - img "QR Code de convite Kudula KUDU-8KEH" [ref=f1e561]
                - generic [ref=f1e564]: Lê com a câmara
              - generic [ref=f1e565]:
                - generic [ref=f1e566]:
                  - generic [ref=f1e567]:
                    - generic [ref=f1e568]: Colegas convidados
                    - generic [ref=f1e574]: 0 / 3
                  - paragraph [ref=f1e577]: Convida 3 colegas para desbloquear o selo Embaixador de Campus.
                - generic [ref=f1e578]:
                  - paragraph [ref=f1e579]: Link pessoal de convite
                  - paragraph [ref=f1e580]: http://127.0.0.1:3000/?ref=KUDU-8KEH
            - generic [ref=f1e581]:
              - generic [ref=f1e582]: Kudula · Nulongi · Protecção de Dados APD (Lei n.º 22/11)
              - generic [ref=f1e583]: QR · 100% Verificado
      - generic [ref=f1e584]:
        - button "Enviar para o WhatsApp" [ref=f1e585] [cursor=pointer]
        - generic [ref=f1e595]:
          - button "Baixar Imagem (WhatsApp / Stories)" [ref=f1e596] [cursor=pointer]
          - button "Imprimir / Salvar PDF" [ref=f1e601] [cursor=pointer]
          - button "Copiar Link de Convite" [ref=f1e607] [cursor=pointer]
      - generic [ref=f1e612]:
        - generic [ref=f1e613]: "Convites activos: 0 · Podes reabrir este passe a qualquer momento em “O Meu Passe Kudu”."
        - button "Ir para o Workspace" [ref=f1e614] [cursor=pointer]
```

# Test source

```ts
  296 |       pageCount: number;
  297 |       wordCount: number;
  298 |     }>).data;
  299 |     expect(doc1.status).toBe('ready');
  300 |     expect(doc1.pageCount).toBe(2);
  301 |     expect(doc1.wordCount).toBeGreaterThan(40);
  302 |     doc1Id = doc1.id;
  303 | 
  304 |     // Upload PDF 2
  305 |     const upload2Res = await api.post(`${baseUrl}/api/v1/documents/upload`, {
  306 |       headers: { Authorization: `Bearer ${user1Token}` },
  307 |       multipart: {
  308 |         workspaceId: workspace1Id,
  309 |         file: {
  310 |           name: 'Metodologia_Qualitativa_Interpretativa.pdf',
  311 |           mimeType: 'application/pdf',
  312 |           buffer: pdfQual,
  313 |         },
  314 |       },
  315 |     });
  316 |     expect(upload2Res.status()).toBe(201);
  317 |     const doc2 = ((await upload2Res.json()) as ApiEnvelope<{
  318 |       id: string;
  319 |       status: string;
  320 |       pageCount: number;
  321 |       wordCount: number;
  322 |     }>).data;
  323 |     expect(doc2.status).toBe('ready');
  324 |     expect(doc2.pageCount).toBe(2);
  325 |     expect(doc2.wordCount).toBeGreaterThan(40);
  326 |     doc2Id = doc2.id;
  327 | 
  328 |     // Verify persisted per-page chunks for BOTH PDFs (page 1 & page 2 preserved accurately)
  329 |     for (const [docId, map] of [
  330 |       [doc1Id, doc1ChunkMap],
  331 |       [doc2Id, doc2ChunkMap],
  332 |     ] as const) {
  333 |       const chunksRes = await api.get(`${baseUrl}/api/v1/documents/${docId}/chunks`, {
  334 |         headers: { Authorization: `Bearer ${user1Token}` },
  335 |       });
  336 |       expect(chunksRes.status()).toBe(200);
  337 |       const chunks = ((await chunksRes.json()) as ApiEnvelope<
  338 |         Array<{ id: string; documentId: string; pageNumber: number; text: string }>
  339 |       >).data;
  340 |       expect(chunks.length).toBeGreaterThanOrEqual(2);
  341 | 
  342 |       const seenPages = new Set<number>();
  343 |       for (const chunk of chunks) {
  344 |         expect(chunk.documentId).toBe(docId);
  345 |         expect(chunk.pageNumber).toBeGreaterThanOrEqual(1);
  346 |         expect(chunk.text.trim().length).toBeGreaterThan(20);
  347 |         seenPages.add(chunk.pageNumber);
  348 |         map.set(chunk.id, chunk);
  349 |       }
  350 |       expect(seenPages.has(1)).toBe(true);
  351 |       expect(seenPages.has(2)).toBe(true);
  352 |     }
  353 |   });
  354 | 
  355 |   test('3. Learning Studio: RAG comparativo via SSE com verificacao estrita de Citation Precision', async () => {
  356 |     // Link both academic PDFs as active sources in the personal workspace
  357 |     const linkRes = await api.patch(`${baseUrl}/api/v1/studio/${workspace1Id}/sources`, {
  358 |       headers: { Authorization: `Bearer ${user1Token}` },
  359 |       data: { linkedDocumentIds: [doc1Id, doc2Id] },
  360 |     });
  361 |     expect(linkRes.status()).toBe(200);
  362 | 
  363 |     // Send the canonical G9 comparative question via Tutor Kudu SSE stream
  364 |     const sseResponse = await fetch(`${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask-stream`, {
  365 |       method: 'POST',
  366 |       headers: {
  367 |         Authorization: `Bearer ${user1Token}`,
  368 |         'Content-Type': 'application/json',
  369 |         Accept: 'text/event-stream',
  370 |         'X-Kudula-Locale': 'pt-AO',
  371 |       },
  372 |       body: JSON.stringify({
  373 |         message: 'Compara as metodologias apresentadas nestes dois documentos',
  374 |         actionKind: 'compare',
  375 |         pedagogicalMode: 'normal',
  376 |       }),
  377 |     });
  378 | 
  379 |     expect(sseResponse.status).toBe(200);
  380 |     const streamId = sseResponse.headers.get('x-stream-id') ?? '';
  381 |     expect(streamId).toMatch(/^sse_/);
  382 |     tutorStreamIdForIdor = streamId;
  383 | 
  384 |     const events = await consumeSseResponse(sseResponse);
  385 |     expect(events.length).toBeGreaterThanOrEqual(2);
  386 | 
  387 |     // Verify strictly ascending sequential SSE event IDs
  388 |     let prevId = 0;
  389 |     for (const ev of events) {
  390 |       expect(ev.id).toBeGreaterThan(prevId);
  391 |       prevId = ev.id;
  392 |     }
  393 |     expect(events[0].event).toBe('stream_init');
  394 | 
  395 |     const doneEvent = events.find((e) => e.event === 'done');
> 396 |     expect(doneEvent).toBeTruthy();
      |                       ^ Error: expect(received).toBeTruthy()
  397 | 
  398 |     const donePayload = doneEvent!.data as {
  399 |       tutorMessage: {
  400 |         id: string;
  401 |         role: string;
  402 |         content: string;
  403 |         citations: Array<{
  404 |           id: string;
  405 |           documentId: string;
  406 |           chunkId: string;
  407 |           pageNumber: number;
  408 |           excerpt: string;
  409 |         }>;
  410 |       };
  411 |       session: {
  412 |         citations: Array<{
  413 |           id: string;
  414 |           documentId: string;
  415 |           chunkId: string;
  416 |           pageNumber: number;
  417 |           excerpt: string;
  418 |         }>;
  419 |       };
  420 |     };
  421 | 
  422 |     expect(donePayload.tutorMessage.role).toBe('tutor');
  423 |     expect(donePayload.tutorMessage.content.trim().length).toBeGreaterThan(30);
  424 |     const citations = donePayload.tutorMessage.citations ?? [];
  425 |     expect(citations.length).toBeGreaterThanOrEqual(1);
  426 | 
  427 |     // STRICT CITATION PRECISION CHECK:
  428 |     // Every citation must map 1-to-1 to a real persisted documentId, real chunkId, and exact pageNumber!
  429 |     const validDocIds = new Set([doc1Id, doc2Id]);
  430 |     for (const citation of citations) {
  431 |       expect(validDocIds.has(citation.documentId)).toBe(true);
  432 |       const chunkMap = citation.documentId === doc1Id ? doc1ChunkMap : doc2ChunkMap;
  433 |       const persistedChunk = chunkMap.get(citation.chunkId);
  434 |       expect(persistedChunk, `Citation chunkId ${citation.chunkId} must exist in DB`).toBeTruthy();
  435 |       expect(citation.pageNumber).toBe(persistedChunk!.pageNumber);
  436 |       expect(citation.excerpt.trim().length).toBeGreaterThan(5);
  437 |     }
  438 |   });
  439 | 
  440 |   test('4. Course Builder (3 modulos) & Resolucao de Quiz de Escolha Multipla Justificada', async () => {
  441 |     // Generate AI-assisted curriculum grounded in both uploaded PDFs
  442 |     const genRes = await api.post(`${baseUrl}/api/v1/courses/generate`, {
  443 |       headers: { Authorization: `Bearer ${user1Token}` },
  444 |       data: {
  445 |         workspaceId: workspace1Id,
  446 |         sourceDocumentIds: [doc1Id, doc2Id],
  447 |         title: 'Minicurso Comparado de Metodologias Cientificas',
  448 |         topic: 'Comparacao entre Metodologia Quantitativa e Qualitativa',
  449 |         targetAudience: 'university',
  450 |         difficultyLevel: 'intermediate',
  451 |         learningObjectives: [
  452 |           'Distinguir desenhos quantitativos e qualitativos',
  453 |           'Avaliar criterios de rigor estatistico e hermeneutico',
  454 |           'Desenhar estrategias de investigacao fundamentadas',
  455 |         ],
  456 |       },
  457 |     });
  458 |     expect(genRes.status()).toBe(200);
  459 |     const generated = ((await genRes.json()) as ApiEnvelope<{
  460 |       proposal: {
  461 |         course: {
  462 |           title: string;
  463 |           description: string;
  464 |           topic: string;
  465 |           targetAudience: 'university';
  466 |           difficultyLevel: 'intermediate';
  467 |           learningObjectives: string[];
  468 |           sourceDocumentIds: string[];
  469 |         };
  470 |         modules: Array<{
  471 |           title: string;
  472 |           description: string;
  473 |           objectives: string[];
  474 |           lessons: Array<{
  475 |             title: string;
  476 |             description: string;
  477 |             pedagogicalObjective: string;
  478 |             keyConcepts: string[];
  479 |             sourceReferences: Array<{
  480 |               documentId: string;
  481 |               documentTitle: string;
  482 |               pageNumbers?: number[];
  483 |               chunkIds?: string[];
  484 |             }>;
  485 |             practicalActivity?: string;
  486 |             estimatedMinutes?: number;
  487 |           }>;
  488 |         }>;
  489 |       };
  490 |     }>).data.proposal;
  491 | 
  492 |     const firstDoc1ChunkId = Array.from(doc1ChunkMap.keys())[0];
  493 |     const firstDoc2ChunkId = Array.from(doc2ChunkMap.keys())[0];
  494 | 
  495 |     // Guarantee exactly 3 grounded modules for G9 acceptance
  496 |     const modules = [...(generated.modules ?? [])].slice(0, 3);
```