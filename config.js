// Public settings for the PSLE Mastery Hub site. Nothing secret lives here:
// a Google OAuth Client ID is designed to be public, and all data stays in the
// signed-in person's private Google Drive folder named below.
window.HUB_CONFIG = {
  clientId: "27353713188-atmp1ic3rkg1l8gknd7mpmc5se0ebvbn.apps.googleusercontent.com",
  folderName: "PSLE Mastery Hub data",  // private Drive folder that holds every card, pack and result
  uid: "main"   // one shared student record: the claude.ai hub mirrors his progress into data~users~main~*
};
