export const env = {
  firebase: {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
  },
  studentEmailDomain: process.env.NEXT_PUBLIC_STUDENT_EMAIL_DOMAIN || 'students.attendra.app',
  timezone: process.env.NEXT_PUBLIC_APP_TIMEZONE || 'Asia/Baghdad',
  universityName: {
    en: process.env.NEXT_PUBLIC_UNIVERSITY_NAME_EN || 'University',
    ar: process.env.NEXT_PUBLIC_UNIVERSITY_NAME_AR || 'الجامعة',
  },
  useEmulators: process.env.NEXT_PUBLIC_USE_EMULATORS === 'true',
};
