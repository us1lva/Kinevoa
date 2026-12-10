import type { CapacitorConfig } from '@capacitor/cli';

// KINEVOA_URL (opcional): endereço HTTPS do site publicado no Netlify.
// Quando definido, o app nativo carrega o site publicado, o que mantém login,
// sincronização e treinador IA funcionando (eles usam /.netlify/functions/...).
const remoteUrl = process.env.KINEVOA_URL;

const config: CapacitorConfig = {
  appId: 'br.com.kinevoa.app',
  appName: 'Kinevoa',
  webDir: 'public',
  server: {
    androidScheme: 'https',
    ...(remoteUrl ? { url: remoteUrl, cleartext: false } : {}),
  },
};

export default config;
