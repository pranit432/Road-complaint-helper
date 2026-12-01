// Every line the app speaks, in English and Hindi. Lines are kept short.

const line = (en, hi) => ({ en, hi });

export const STRINGS = {
  homeAsk: line("Report, check status, or delete?", "शिकायत, स्टेटस, या डिलीट?"),
  restore: line("Continue your unfinished complaint?", "क्या अधूरी शिकायत आगे बढ़ाएं?"),
  problemAsk: line("What is the problem?", "क्या समस्या है?"),
  aiNotice: line("Your words may be sent to an outside AI service.", "आपकी बात किसी बाहरी एआई सेवा को भेजी जा सकती है।"),
  noPersonal: line("Please don't say names or phone numbers.", "नाम या फ़ोन नंबर न बोलें।"),
  confirmType: line("{type}. Correct?", "{type}। सही है?"),
  photoType: line("From your photo: {type}. Correct?", "आपकी फ़ोटो से: {type}। सही है?"),
  photoUnsure: line("I couldn't tell from the photo.", "फ़ोटो से पता नहीं चला।"),
  pickType: line("Say it again, or tap one.", "फिर से बोलें, या चुनें।"),
  chooseOther: line("I will choose Other road problem. Is that okay?", "मैं सड़क की कोई और समस्या चुनूं? ठीक है?"),
  describe: line("Tell me where it is, and since when.", "बताइए यह कहां है, और कब से है।"),
  askCity: line("Which city or area is it in?", "यह किस शहर या इलाके में है?"),
  askPlace: line("Which street or place?", "कौन सी सड़क या जगह?"),
  askLandmark: line("Is there a landmark nearby?", "पास में कोई दुकान या मशहूर जगह है?"),
  askDuration: line("Since when?", "यह कब से है?"),
  askProblem: line("Describe the problem again.", "समस्या दोबारा बताइए।"),
  tryDifferent: line("Speak a little slower, or use Type instead.", "थोड़ा धीरे बोलें, या टाइप करें।"),
  askDanger: line("Is anyone in danger right now?", "क्या अभी किसी को खतरा है?"),
  shallContinue: line("Shall we continue?", "क्या हम आगे बढ़ें?"),
  reviewIntro: line("Here is your complaint.", "आपकी शिकायत यह है।"),
  reviewAsk: line("Say yes to save, or say change.", "सेव करने के लिए हां कहें, या कहें बदलो।"),
  whatChange: line("What should I change?", "क्या बदलना है?"),
  keepAsk: line("Nothing changed. Save it?", "कुछ नहीं बदला। सेव करें?"),
  loginWhy: line("We need your number to check your complaint later.", "बाद में शिकायत देखने के लिए आपका नंबर चाहिए।"),
  askPhone: line("Say or type your mobile number.", "अपना मोबाइल नंबर बोलें या टाइप करें।"),
  confirmPhone: line("Is the number on screen correct?", "क्या स्क्रीन पर नंबर सही है?"),
  askPin: line("Type your PIN so people nearby can't hear it.", "अपना पिन टाइप करें, ताकि आसपास कोई न सुने।"),
  accountCreated: line("New account created.", "नया अकाउंट बन गया।"),
  wrongPin: line("Wrong PIN. {n} tries left.", "गलत पिन। {n} कोशिश बाकी हैं।"),
  locked: line("Too many wrong PINs. Try again in {n} minutes.", "कई बार गलत पिन। {n} मिनट बाद कोशिश करें।"),
  tooMany: line("Too many attempts. Please wait and try again.", "बहुत कोशिशें हो गईं। थोड़ी देर बाद कोशिश करें।"),
  authFailed: line("Sign in did not work. Please try again.", "साइन इन नहीं हुआ। फिर कोशिश करें।"),
  saved: line("Saved. Your complaint number is {number}.", "सेव हो गई। आपका शिकायत नंबर है {number}।"),
  notSent: line("It is prepared, but not sent.", "यह तैयार है, पर भेजी नहीं गई है।"),
  saveFailed: line("Your complaint was not saved. Try again?", "आपकी शिकायत सेव नहीं हुई। फिर कोशिश करें?"),
  limit: line("You've reached today's limit of 5 complaints.", "आज की 5 शिकायतों की सीमा पूरी हो गई है।"),
  draftKept: line("Your draft is kept on this device.", "आपका ड्राफ्ट इस फ़ोन पर रखा गया है।"),
  shareAsk: line("Send on WhatsApp, copy, or done?", "WhatsApp पर भेजें, कॉपी करें, या बस?"),
  waOpened: line("WhatsApp opened. Check that you sent it.", "WhatsApp खुल गया। देख लें कि आपने भेज दिया।"),
  waBlocked: line("Tap the WhatsApp button to open it.", "खोलने के लिए WhatsApp बटन दबाएं।"),
  copied: line("Copied. Paste it into your city portal.", "कॉपी हो गया। इसे अपने शहर के पोर्टल में पेस्ट करें।"),
  copyBlocked: line("Tap the Copy button to copy it.", "कॉपी करने के लिए कॉपी बटन दबाएं।"),
  didYouSend: line("Did you send your last complaint?", "क्या आपने पिछली शिकायत भेज दी?"),
  statusIs: line("Complaint {number}. {type}. {place}. Status: {status}.", "शिकायत {number}। {type}। {place}। स्थिति: {status}।"),
  lookupIs: line("{type}. Status: {status}. Created on {date}.", "{type}। स्थिति: {status}। तारीख {date}।"),
  askNumber: line("Say your complaint number, digit by digit.", "अपना शिकायत नंबर एक-एक अंक करके बोलें।"),
  noneSaved: line("You have no saved complaint.", "आपकी कोई सेव की गई शिकायत नहीं है।"),
  noSuchNumber: line("No complaint with that number.", "इस नंबर की कोई शिकायत नहीं मिली।"),
  serverDown: line("I could not reach the server. Please try again later.", "सर्वर से संपर्क नहीं हुआ। बाद में कोशिश करें।"),
  confirmDelete: line("Delete all your complaints from view?", "क्या आपकी सभी शिकायतें हटा दें?"),
  deleted: line("Your complaints are removed. Your account stays.", "आपकी शिकायतें हटा दी गईं। आपका अकाउंट रहेगा।"),
  notDeleted: line("Nothing was deleted.", "कुछ नहीं हटाया गया।"),
  confirmCancel: line("Cancel this complaint?", "क्या यह शिकायत रद्द करें?"),
  cancelled: line("Cancelled.", "रद्द कर दिया।"),
  sayYesNo: line("Please say yes or no.", "कृपया हां या नहीं कहें।"),
  didNotHear: line("I didn't hear you. Please try again.", "सुनाई नहीं दिया। फिर से बोलें।"),
  didNotGet: line("I didn't get that.", "मैं समझ नहीं पाया।"),
  badPhone: line("I need a 10-digit mobile number.", "10 अंकों का मोबाइल नंबर चाहिए।"),
  stopped: line("I stopped listening. Your answers are kept. Tap Try again.", "मैंने सुनना रोक दिया। आपके जवाब सुरक्षित हैं। फिर कोशिश करें दबाएं।"),
  locationAdded: line("Location added.", "लोकेशन जोड़ दी गई।"),
  locationFailed: line("Location not added. Continuing.", "लोकेशन नहीं जुड़ी। आगे बढ़ते हैं।"),
};

export const LABELS = {
  issue_type: line("Problem type", "समस्या का प्रकार"),
  problem: line("Description", "विवरण"),
  city: line("City or area", "शहर या इलाका"),
  place: line("Place", "जगह"),
  landmark: line("Landmark", "पहचान"),
  duration: line("Since", "कब से"),
  danger: line("Danger now", "अभी खतरा"),
  location_url: line("Map link", "मैप लिंक"),
};

export const UI = {
  yes: line("Yes", "हां"),
  no: line("No", "नहीं"),
  dontKnow: line("I don't know", "नहीं पता"),
  keep: line("Nothing to change", "कुछ नहीं बदलना"),
  useLocation: line("Use my location", "मेरी लोकेशन जोड़ें"),
  whatsapp: line("Send on WhatsApp", "WhatsApp पर भेजें"),
  copy: line("Copy complaint", "शिकायत कॉपी करें"),
  done: line("Go home", "होम पर जाएँ"),
  signIn: line("Sign in instead", "साइन इन करें"),
  otherNumber: line("Use another number", "दूसरा नंबर डालें"),
  found: line("found automatically", "अपने आप मिला"),
  answered: line("you answered", "आपने बताया"),
};

export function t(key, lang, values = {}) {
  return STRINGS[key][lang].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

export const yesNoText = (value, lang) => UI[value ? "yes" : "no"][lang];

// Stored statuses are English; translate them for Hindi.
export function statusText(status, lang) {
  if (lang === "en") return status;
  return status
    .replace(/^Prepared, not sent$/, "तैयार है, भेजी नहीं गई")
    .replace(/^Opened in WhatsApp on (.+)$/, "$1 को WhatsApp में खोली गई")
    .replace(/^Sent by you on (.+)$/, "आपने $1 को भेजी");
}

// Digits are spaced out so they are read one at a time.
export const spokenNumber = (number) => number.replace(/\D/g, "").split("").join(" ");

// Fixed text on the screen. Only one language is shown at a time.
export const PAGE = {
  title: line("Road Complaint Helper", "सड़क शिकायत सहायक"),
  subtitle: line("Report road problems by voice", "सड़क की समस्या बोलकर बताएं"),
  languageLabel: line("Language", "भाषा"),
  tapAndSpeak: line("Tap and speak", "टैप करें और बोलें"),
  report: line("Report a problem", "शिकायत करें"),
  check: line("My complaints", "मेरी शिकायतें"),
  latestTitle: line("Latest complaint", "ताज़ा शिकायत"),
  seeAll: line("See all", "सभी देखें"),
  noComplaintsYet: line("Your complaints will appear here after you save one.", "शिकायत सेव करने के बाद वह यहां दिखेगी।"),
  loadFailed: line("Couldn't load your complaints. Try again.", "शिकायतें लोड नहीं हो सकीं। फिर कोशिश करें।"),
  loading: line("Loading…", "लोड हो रहा है…"),
  details: line("Details", "विवरण"),
  addPhoto: line("Add photo", "फ़ोटो जोड़ें"),
  removePhoto: line("Remove", "हटाएं"),
  photoTooBig: line("The photo is too large. Try another one.", "फ़ोटो बहुत बड़ी है। दूसरी चुनें।"),
  photoNotImage: line("Please choose a photo.", "कृपया फ़ोटो चुनें।"),
  photoHint: line("A photo is optional. Location data is removed from it.", "फ़ोटो देना ज़रूरी नहीं है। उसमें से लोकेशन हटा दी जाती है।"),
  photoUnsupported: line("Photo sharing needs Chrome on Android.", "फ़ोटो भेजने के लिए एंड्रॉइड पर क्रोम चाहिए।"),
  photoInvalid: line("The photo was not accepted. Remove it or try another.", "फ़ोटो स्वीकार नहीं हुई। उसे हटाएं या दूसरी चुनें।"),
  photoAlt: line("Photo of the problem", "समस्या की फ़ोटो"),
  map: line("Problem map", "समस्या का नक्शा"),
  mapAbout: line(
    "Reports that people chose to add. Places are approximate, to about 100 metres. Reports are not verified.",
    "ये वे शिकायतें हैं जिन्हें लोगों ने खुद जोड़ा है। जगह लगभग सौ मीटर के अंदाज़े से दिखती है। इनकी पुष्टि नहीं हुई है।",
  ),
  mapSample: line("Sample data for a demo. These are not real reports.", "यह डेमो के लिए नमूना है। ये असली शिकायतें नहीं हैं।"),
  mapSummary: line("Reports: {total}. Areas: {areas}. Most common: {type}.", "शिकायतें: {total}। इलाके: {areas}। सबसे ज़्यादा: {type}।"),
  mapEmpty: line("No reports are on the map yet.", "अभी नक्शे पर कोई शिकायत नहीं है।"),
  mapHear: line("Hear summary", "सारांश सुनें"),
  mapZoomIn: line("Zoom in", "बड़ा करें"),
  mapZoomOut: line("Zoom out", "छोटा करें"),
  mapAreas: line("Areas with the most reports", "सबसे ज़्यादा शिकायतों वाले इलाके"),
  mapArea: line("Area {n}", "इलाका {n}"),
  mapAdd: line("I'm at the problem: add it to the map", "मैं समस्या के पास हूं: नक्शे पर जोड़ें"),
  mapAddHint: line(
    "Optional. The public map shows only the problem type, a place to about 100 metres, and a count. Your location is rounded before it is sent, and the map position is not added to the letter.",
    "ज़रूरी नहीं है। सबको दिखने वाले नक्शे पर सिर्फ़ समस्या का प्रकार, लगभग सौ मीटर के अंदाज़े से जगह, और गिनती दिखती है। भेजने से पहले आपकी लोकेशन को अंदाज़न बना दिया जाता है, और नक्शे की जगह पत्र में नहीं जुड़ती।",
  ),
  mapSkipped: line(
    "Saved, but not added to the map: today's map limit for this network is reached.",
    "शिकायत सेव हो गई, पर नक्शे पर नहीं जुड़ी: इस नेटवर्क की आज की नक्शा सीमा पूरी हो गई है।",
  ),
  mapFinding: line("Finding your location…", "आपकी जगह ढूंढ रहे हैं…"),
  mapAdded: line("It will appear on the map after you save.", "सेव करने के बाद यह नक्शे पर दिखेगी।"),
  mapFailed: line(
    "A precise enough location was not available. You can save without the map.",
    "सही जगह नहीं मिल पाई। आप नक्शे के बिना सेव कर सकते हैं।",
  ),
  showPhoto: line("Show a photo", "फ़ोटो दिखाएं"),
  showPhotoHint: line(
    "The photo is sent to an outside AI service to suggest the problem. It is also added to your complaint; you can remove it before saving. Avoid faces and number plates.",
    "समस्या पहचानने के लिए फ़ोटो किसी बाहरी एआई सेवा को भेजी जाती है। यह आपकी शिकायत में भी जुड़ती है; सेव करने से पहले इसे हटा सकते हैं। चेहरे और नंबर प्लेट न दिखाएं।",
  ),
  photoLooking: line("Looking at your photo…", "आपकी फ़ोटो देख रहे हैं…"),
  remove: line("Delete my complaints", "मेरी शिकायतें हटाएं"),
  needChrome: line("Please open this in Chrome. Typing still works here.", "कृपया इसे क्रोम में खोलें। यहां टाइप करना अब भी काम करता है।"),
  noHindiVoice: line("No Hindi voice was found on this device. All questions stay on screen.", "इस डिवाइस पर हिंदी आवाज़ नहीं मिली। सभी सवाल स्क्रीन पर दिखेंगे।"),
  chipForced: line("Built-in extraction (forced)", "बिल्ट-इन तरीका (चुना गया)"),
  chipNoKey: line("AI key not set: using built-in extraction", "एआई की चाबी सेट नहीं है: बिल्ट-इन तरीका चालू"),
  chipFallback: line("AI unavailable: using built-in extraction", "एआई उपलब्ध नहीं: बिल्ट-इन तरीका चालू"),
  chipOn: line("AI extraction on", "एआई से जानकारी निकालना चालू"),
  chipConfigured: line("AI extraction configured", "एआई सेट है"),
  toastFallback: line("AI unavailable, switched to built-in extraction", "एआई उपलब्ध नहीं, बिल्ट-इन तरीका चालू किया गया"),
  footer: line("This app prepares complaints. It does not send them to any government office.", "यह ऐप शिकायत तैयार करता है। इसे किसी सरकारी दफ़्तर को नहीं भेजता।"),
};

// Mic control label. Only the active language is shown.
export const MIC = {
  idle: line("Tap and speak", "बोलने के लिए दबाएँ"),
  speaking: line("Listen…", "सुनिए…"),
  listening: line("Listening…", "सुन रहे हैं…"),
  processing: line("Understanding…", "समझ रहे हैं…"),
  error: line("No sound. Tap to speak", "आवाज़ नहीं आई। दबाकर बोलें"),
};

// Buttons and labels on the question screens.
export const TURN = {
  type: line("Type instead", "टाइप करें"),
  send: line("OK", "ठीक"),
  back: line("Back", "पीछे"),
  cancel: line("Cancel", "रद्द करें"),
  retry: line("Try again", "फिर कोशिश करें"),
  pin: line("4-digit PIN", "4 अंकों का पिन"),
  home: line("Home", "होम"),
  hintRepeat: line("Say “repeat”", "“दोबारा” बोलें"),
  hintCancel: line("Say “cancel”", "“बंद करो” बोलें"),
  help: line("Help", "मदद"),
  helpTitle: line("Voice commands", "आवाज़ के कमांड"),
  example: line("For example: MG Road, near Sharma Store, for two days.", "जैसे: एमजी रोड, शर्मा स्टोर के पास, दो दिन से।"),
};

// Why the microphone did not work.
export const MIC_ERRORS = {
  "not-allowed": line(
    "The microphone is blocked. Allow it using the icon next to the address bar, then tap to speak.",
    "माइक बंद है। एड्रेस बार के पास वाले आइकन से अनुमति दें, फिर बोलने के लिए टैप करें।",
  ),
  "audio-capture": line("No microphone was found. You can type instead.", "माइक नहीं मिला। आप टाइप कर सकते हैं।"),
  network: line("Speech recognition needs internet. Try again, or type.", "आवाज़ पहचानने के लिए इंटरनेट चाहिए। फिर कोशिश करें या टाइप करें।"),
  unsupported: line("Please open this in Chrome. You can still type.", "कृपया इसे क्रोम में खोलें। आप टाइप भी कर सकते हैं।"),
  other: line("Tap to speak.", "बोलने के लिए टैप करें।"),
};

// Settings sheet and voice picker.
export const SETTINGS = {
  open: line("Settings", "सेटिंग"),
  close: line("Close", "बंद करें"),
  title: line("Voice settings", "आवाज़ की सेटिंग"),
  hindiVoice: line("Hindi voice", "हिंदी आवाज़"),
  englishVoice: line("English voice", "अंग्रेज़ी आवाज़"),
  hear: line("Hear it", "सुनें"),
  // Spoken in the voice's own language, so pick it by the language being tested, not the screen language.
  sample: line("Hello. This is how I will speak.", "नमस्ते। मैं ऐसे बोलूँगा।"),
  noHindiVoice: line("No Hindi voice on this device. Text stays on screen.", "इस डिवाइस पर हिंदी आवाज़ नहीं है। सवाल स्क्रीन पर लिखे रहेंगे।"),
  female: line("Female", "महिला"),
  male: line("Male", "पुरुष"),
};
