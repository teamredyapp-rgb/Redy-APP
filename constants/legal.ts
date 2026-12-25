/**
 * Legal text shown in the app: Terms of Service and Privacy Policy.
 *
 * DRAFT for a lawyer to review. Every `[fill this in: …]` below must be
 * replaced before release (search the repo for "fill this in"). The text
 * describes what the code does today; update it when the app changes.
 */

export const LEGAL = {
  appName: 'Redy',
  company: '[fill this in: company or your full legal name]',
  address: '[fill this in: postal address]',
  email: '[fill this in: privacy and support email]',
  country: '[fill this in: country whose law applies, e.g. the state or country you are based in]',
  /** The youngest age allowed to make an account. The onboarding age check must match it. */
  minAge: 13,
  updated: 'December 24, 2026',
} as const;

export interface LegalSection {
  heading: string;
  /** Each string is one paragraph. A string starting with "• " is a bullet. */
  body: string[];
}

export interface LegalDocument {
  title: string;
  intro: string;
  sections: LegalSection[];
}

const L = LEGAL;

// ─── Terms of Service ──────────────────────────────────────────────────────────

export const TERMS: LegalDocument = {
  title: 'Terms of Service',
  intro:
    `These terms are the agreement between you and ${L.company} ("we", "us") for using ${L.appName}. ` +
    'By creating an account or using the app you agree to them. If you do not agree, please do not use the app.',
  sections: [
    {
      heading: 'Who can use Redy',
      body: [
        `You must be at least ${L.minAge} years old. If you are under 18, you need a parent or guardian to agree to these terms and to use the app with you.`,
        'You must give accurate details when you sign up and keep your password private. You are responsible for what happens on your account.',
      ],
    },
    {
      heading: 'Not medical advice',
      body: [
        'Redy is a fitness and wellness tool. It is not medical advice, and it does not diagnose, treat or prevent any condition.',
        'Calorie, protein, carb, fat, recovery and workout numbers are general estimates based on what you enter. They may be wrong for you.',
        'Talk to a doctor or other qualified professional before you start a new exercise program or change how you eat, especially if you are pregnant, have a medical condition, take medication, or have or have had an eating disorder.',
        'Stop exercising and get help if you feel pain, dizziness or faintness. You exercise and use the app at your own risk.',
      ],
    },
    {
      heading: 'AI food scanning',
      body: [
        'When you photograph food, the photo is analysed by an artificial intelligence service to estimate what it is and its nutrition. Results can be wrong, including the food, the portion and the numbers.',
        'Always check the result before you add it. Do not rely on it for allergies, medical diets or any decision where an error could harm you.',
      ],
    },
    {
      heading: 'Your content',
      body: [
        'Your workouts, meals, check-ins, weight, names and other things you add stay yours. You give us permission to store, process and display them as needed to run the app for you, including showing your handle, name, level and training activity to friends and people in a shared workout.',
        'Do not add content that is unlawful, hateful, harassing, sexual, or that pretends to be someone else. Do not use a handle or name that infringes anyone else’s rights.',
      ],
    },
    {
      heading: 'Friends and shared workouts',
      body: [
        'Friends and Link Up let you connect with other people. Only add or train with people you know. Be respectful. We may remove a handle, end a session or suspend an account that breaks these terms.',
        'We do not check or control what other users do outside the app. Meet and train with people at your own risk.',
      ],
    },
    {
      heading: 'Acceptable use',
      body: [
        'Do not misuse the app. This includes trying to access other users’ data, breaking or overloading our systems, reverse engineering the app, scraping it, sending spam, or using it to break the law.',
      ],
    },
    {
      heading: 'Our rights',
      body: [
        `${L.appName}, its design, text, code and the exercise library belong to us or our licensors. We give you a personal, non-transferable, revocable licence to use the app. Food data comes from Open Food Facts and is available under the Open Database Licence.`,
      ],
    },
    {
      heading: 'Changes, suspension and ending',
      body: [
        'We may change or stop features, and we may update these terms. If a change is important we will tell you in the app or by email before it applies. Using the app after a change means you accept it.',
        'You can stop using Redy at any time. You can delete your account yourself in the app: open the account sheet and tap Delete account. We may suspend or close an account that breaks these terms or puts others at risk.',
      ],
    },
    {
      heading: 'No guarantees and limit of liability',
      body: [
        'The app is provided "as is" and "as available". We do not promise it will be error-free, always available, or that your data will never be lost, so keep your own record of anything important.',
        'To the extent the law allows, we are not liable for indirect or consequential losses, or for injury or harm that comes from how you use the workout or nutrition information. Nothing in these terms limits any right you have by law that cannot be limited, or our liability for death or personal injury caused by our negligence, or for fraud.',
      ],
    },
    {
      heading: 'Governing law',
      body: [
        `These terms are governed by the law of ${L.country}. If you are a consumer, you also keep the mandatory consumer rights of the country where you live.`,
      ],
    },
    {
      heading: 'Contact',
      body: [`${L.company}\n${L.address}\n${L.email}`],
    },
  ],
};

// ─── Privacy Policy ────────────────────────────────────────────────────────────

export const PRIVACY: LegalDocument = {
  title: 'Privacy Policy',
  intro:
    `This policy explains what ${L.appName} collects, why, who sees it, and the choices you have. ` +
    `The controller of your data is ${L.company}.`,
  sections: [
    {
      heading: 'What we collect',
      body: [
        'Account: your email address and password. We never see your password in plain text; it is stored securely by our provider.',
        'Profile: first name or username, age, gender, height, weight, goal weight, body fat (if you add it), activity level, goal, your unit preference, and a handle and friend code.',
        'Health and fitness data you log: workouts and sets, meals and nutrition, weight history, daily check-ins (sleep, energy, soreness, mood), your recovery score, favorite exercises, XP and badges. Some of this is health-related data.',
        'Social: friend requests, friendships, and the Link Up sessions you host or join, with the sets, volume and records shown to the people in them. Which workouts you put on your story, and when. If you report or block someone, we store that too.',
        'Photos: if you scan food with the camera, the photo you take. We do not keep the photo after the result is sent back to you.',
        'On your phone only: your step count (read from the motion sensor if you turn it on), your settings, favorite and recent foods, a workout in progress, which stories you have seen, and the last email you used to sign in. These stay on your device.',
        'We do not use advertising or analytics tools, do not track you across other apps or websites, and do not use cookies in the mobile app.',
      ],
    },
    {
      heading: 'Why we use it',
      body: [
        'To create your account and sign you in.',
        'To run the features you asked for: logging, targets and scores, progress, friends and shared workouts, and food photo recognition.',
        'To calculate your calorie and macro targets from your age, gender, height, weight, activity and goal.',
        'To keep the app secure, fix problems, and meet legal obligations.',
        'Where the law requires a legal basis (for example in the UK and EU): we use your data to provide the service you signed up for (contract), and you give consent for health data and for sending food photos to the AI service. You can withdraw consent at any time by stopping those features or deleting your account.',
      ],
    },
    {
      heading: 'Who we share it with',
      body: [
        'We do not sell your personal data, and we do not share it for advertising.',
        '• Supabase hosts our database, sign-in and server functions. Your account and logged data are stored there.',
        '• Anthropic provides the AI that reads food photos. When you scan food, the photo is sent from our server to Anthropic to get the estimate. We send the image only, not your name or email.',
        '• Open Food Facts answers food searches and barcode scans. The search text or barcode you enter is sent to it; it is not linked to your account.',
        '• Other users: friends and people in a shared workout can see your handle, display name, level and XP, how many workouts you did this week and when you last trained. Friends also see your XP, time trained and Link Ups this week on the weekly board. If you put a workout on your story, your friends can see it (its name, time, weight, lifts, sets and records) for 24 hours or until you take it down. Nothing else from your profile is shown to them.',
        'We may also disclose data if the law requires it, or to protect people’s safety or our rights.',
      ],
    },
    {
      heading: 'Where your data is stored',
      body: [
        'Our providers may process data in countries other than yours, including the United States. Where required, we rely on approved safeguards such as standard contractual clauses.',
      ],
    },
    {
      heading: 'How long we keep it',
      body: [
        'We keep your account and logged data while your account is open. When you delete your account in the app (account sheet, Delete account), we delete your account and the data tied to it straight away, except what we must keep for legal reasons. Backups are cleared on their normal cycle.',
        'Food photos are not stored by us. Anthropic handles them under its own terms, which apply to the photos sent to it.',
      ],
    },
    {
      heading: 'Your rights and choices',
      body: [
        'Depending on where you live (for example under the GDPR in the EU and UK, or state laws such as the CCPA in California), you can ask to access, correct, delete, export, or restrict the use of your data, object to it, and withdraw consent. You will not be treated worse for using these rights.',
        `In the app you can update your weight, goal weight and handle, download a copy of your data and delete your account. For anything else, including correcting other profile details, email ${L.email}. We will answer within the time the law allows. You can also complain to your local data protection authority.`,
        'You can use search and barcode lookups without an account. You can turn off step tracking and camera access in your phone settings.',
      ],
    },
    {
      heading: 'Children',
      body: [
        `${L.appName} is not for children under ${L.minAge}. We do not knowingly collect data from them. If you think a child has given us data, email us and we will delete it.`,
      ],
    },
    {
      heading: 'Security',
      body: [
        'Data is sent over encrypted connections, and the database allows each signed-in user to read and change only their own data (plus the limited friend information described above). No system is perfectly secure. If a breach affects you, we will tell you as the law requires.',
      ],
    },
    {
      heading: 'Changes to this policy',
      body: [
        `We may update this policy. The date at the top shows the latest version (${L.updated}). If a change is important we will tell you in the app or by email.`,
      ],
    },
    {
      heading: 'Contact',
      body: [`${L.company}\n${L.address}\n${L.email}`],
    },
  ],
};

// ─── Accessibility statement ───────────────────────────────────────────────────

export const ACCESSIBILITY: LegalDocument = {
  title: 'Accessibility',
  intro:
    `${L.appName} should work for everyone. We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 level AA in the app, ` +
    'and we keep improving it. This statement describes what we do and how to tell us about a problem.',
  sections: [
    {
      heading: 'What we do',
      body: [
        '• Buttons and controls have labels for screen readers (VoiceOver and TalkBack).',
        '• Touch targets are at least 44 points on iPhone and 48 on Android.',
        '• Text follows your phone\u2019s text size setting, up to twice the normal size in most places.',
        '• Light and dark looks, with text and controls chosen for strong contrast.',
        '• Animations are reduced or turned off when your phone\u2019s Reduce Motion setting is on.',
        '• Important messages, such as new personal records, are announced to screen readers.',
      ],
    },
    {
      heading: 'Known limits',
      body: [
        'A few small labels and the tab bar limit how large text can grow so they stay on screen. The charts show their numbers as text, but a full text description for every chart is still in progress.',
      ],
    },
    {
      heading: 'Tell us about a problem',
      body: [
        `If something in ${L.appName} is hard to use, email ${L.email} and say which screen and what phone you use. We will reply and work on a fix.`,
      ],
    },
  ],
};

// ─── Open-source licences ──────────────────────────────────────────────────────

export const LICENCES: LegalDocument = {
  title: 'Licences',
  intro: `${L.appName} is built with open-source software and open data. Thank you to everyone who makes them.`,
  sections: [
    {
      heading: 'Food data',
      body: [
        'Food names, barcodes and nutrition come from Open Food Facts (openfoodfacts.org). The database is available under the Open Database Licence (ODbL), and its individual contents under the Database Contents Licence.',
      ],
    },
    {
      heading: 'Fonts',
      body: ['Big Shoulders Display, copyright The Big Shoulders Project Authors, and Figtree, copyright The Figtree Project Authors, are used under the SIL Open Font Licence 1.1.'],
    },
    {
      heading: 'Software',
      body: [
        'React, React Native, Expo, Expo Router, React Navigation, React Native Reanimated, React Native Gesture Handler, React Native SVG and Supabase JavaScript are used under the MIT licence.',
        'Icons come from Ionicons, used under the MIT licence.',
        'The full licence text for each package is in its source repository and in the app\u2019s node_modules folder.',
      ],
    },
  ],
};
