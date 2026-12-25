import { bnIN } from "@clerk/localizations";

// Clerk's Bengali strings, with the app's Bengali name: the Clerk application name is English ("Ramadan Planner").
// Its own module so only pages that show a Clerk form or menu download it (see useClerkBengali in __root.tsx).
export const CLERK_BN = {
  ...bnIN,
  // Missing in Clerk's bnIN (it falls back to English).
  formFieldInputPlaceholder__signUpPassword: "একটি পাসওয়ার্ড তৈরি করুন",
  signIn: { ...bnIN.signIn, start: { ...bnIN.signIn?.start, title: "রমজান প্ল্যানারে সাইন ইন করুন" } },
};
