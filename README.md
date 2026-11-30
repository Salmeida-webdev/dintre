# Dintre — jornada do colaborador

Sistema demonstrativo de gestão de RH para acompanhar a jornada interna do colaborador, da admissão ao desligamento. O ambiente usa exclusivamente registros fictícios e oferece visões distintas para RH, gestores e colaboradores.

## O que o sistema demonstra

- Cadastro e consulta de colaboradores com acesso por perfil.
- Admissão, integração e desligamento com responsáveis, prazos e etapas acompanháveis.
- Solicitações internas com aprovação ou devolução justificada.
- Documentos, treinamentos, ponto demonstrativo, comunicados e políticas.
- Alertas configuráveis e explicáveis, mais histórico das ações relevantes.

## Tecnologias

- React, TypeScript e Vinext.
- Cloudflare Workers e D1 para API e persistência demonstrativa.
- Drizzle ORM para o esquema SQLite/D1.

Não há integração com folha, eSocial, relógio de ponto ou serviços pagos de IA. As automações apenas sinalizam prazos e pendências; não tomam decisões sobre pessoas.

## Execução local

Requisitos: Node.js 22.13 ou superior.

```sh
npm ci
npm run dev
```

Para gerar o build de produção do Worker:

```sh
npm run build
```

As migrações SQL ficam em `drizzle/`. O banco local de desenvolvimento é isolado em `.wrangler/` e não deve ser versionado. Credenciais e variáveis locais ficam em `.env*` ou `.dev.vars*`, também ignorados pelo Git.

## Demonstração segura

Use apenas os perfis e registros fictícios fornecidos pelo próprio ambiente. Não insira dados reais de trabalhadores.

---

Desenvolvido por LMX Soluções Digitais/Segundo Almeida.
