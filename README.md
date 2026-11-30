# Dintre — jornada do colaborador

Sistema demonstrativo de gestão de RH para organizar a jornada interna da admissão ao desligamento. Todo o conteúdo de pessoas e processos é fictício; não use dados reais de trabalhadores.

## O que o sistema demonstra

- Perfis de demonstração para RH, gestor e colaborador, com visões e ações diferentes.
- Admissão, onboarding, solicitações, ponto demonstrativo, documentos, treinamentos e desligamentos.
- Aprovações com justificativa e histórico de ações relevantes.
- Alertas por prazo configurável, sem decisões automáticas sobre pessoas.
- Dados persistidos em Cloudflare D1.

Não há integração com folha, eSocial, relógio de ponto ou serviços pagos de IA.

## Arquitetura de publicação

A aplicação e a API executam em um Cloudflare Worker com binding direto para o D1 `dintre-prod`. A Netlify publica apenas o proxy de entrada para manter `https://dintre.netlify.app` como endereço do sistema. Esse desenho evita armazenar uma chave de API da Cloudflare na Netlify.

O Worker envia cabeçalhos de segurança com CSP por requisição e nonce. O app usa sessões demonstrativas em cookies `HttpOnly`, `Secure` e `SameSite` em produção. O banco recebe registros fictícios no primeiro acesso, se estiver vazio.

## Desenvolvimento e validação

Requisito: Node.js 22.13 ou superior.

```sh
npm ci
npm run dev
```

Build do Worker Cloudflare:

```sh
npm run build
```

Artefato mínimo de proxy da Netlify:

```sh
npm run build:netlify-proxy
```

As migrações SQL estão em `drizzle/`. O identificador do D1 usado pelo binding está em `vite.config.ts`; o nome do binding é `DB`. Credenciais locais ficam em `.env*` ou `.dev.vars*`, que não devem ser versionados.

## Demonstração

Os perfis exibidos na entrada são cenários fictícios de apresentação, sem senha. Eles não representam controle de identidade corporativo. Use apenas os dados de demonstração fornecidos e não insira dados reais.

---

Desenvolvido por LMX Soluções Digitais/Segundo Almeida.
