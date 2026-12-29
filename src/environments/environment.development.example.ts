import type { Environment } from './environment.model';

/**
 * Copy this file to `environment.development.ts` and fill in your local
 * development values. `environment.development.ts` is gitignored and must
 * never be committed.
 */
export const environment: Environment = {
  production: false,
  firebase: {
    apiKey: 'YOUR_DEV_API_KEY',
    authDomain: 'dev-project.firebaseapp.com',
    projectId: 'dev-project-id',
    storageBucket: 'dev-project.appspot.com',
    messagingSenderId: '000000000000',
    appId: '1:000000000000:web:devplaceholder'
  },
  auth0: {
    domain: 'dev-tenant.us.auth0.com',
    clientId: 'YOUR_DEV_AUTH0_CLIENT_ID'
  },
  emailjs: {
    publicKeys: {
      contacto: 'YOUR_EMAILJS_CONTACTO_PUBLIC_KEY',
      servicos: 'YOUR_EMAILJS_SERVICOS_PUBLIC_KEY',
      vagas: 'YOUR_EMAILJS_VAGAS_PUBLIC_KEY'
    },
    services: {
      contacto: 'service_contacto',
      servicos: 'service_servicos',
      vagas: 'service_vagas'
    },
    templates: {
      contacto: 'template_contacto',
      contactoPagina: 'template_contacto_pagina',
      servico: 'template_servico',
      vaga: 'template_vaga'
    }
  }
};
