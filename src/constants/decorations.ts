export interface EmojiCategory {
  id: string;
  label: string;
  items: string[];
}

export interface ClipArtItem {
  id: string;
  name: string;
  category: 'pastel' | 'love' | 'floral' | 'party' | 'frames';
  svgDataUrl: string;
}

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys',
    items: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃',
      '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙',
      '🥲', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫',
      '🤔', '🫡', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄',
      '😌', '😔', '😪', '😴', '😷', '🤒', '🤕', '🤢', '🥵', '🥶',
      '😎', '🤓', '🧐', '😕', '😟', '🙁', '😮', '😯', '😲', '😳',
      '🥺', '🥹', '😭', '😱', '😖', '😞', '😓', '😩', '😫', '🥱',
      '😤', '😡', '🤬', '🤯', '🤠', '🥳', '🥸', '🥺', '😻', '🙈',
    ],
  },
  {
    id: 'love',
    label: 'Love',
    items: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '🩷',
      '🩵', '🩶', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘',
      '💝', '💟', '❤️‍🔥', '❤️‍🩹', '💋', '💌', '💒', '💍', '💎', '💐',
      '🌹', '🌷', '🌺', '🌸', '🥰', '😘', '😍', '🫶', '💑', '👩‍❤️‍👨',
      '👩‍❤️‍👩', '👨‍❤️‍👨', '💏', '👰', '🤵', '🧸', '🎀', '🛍️', '🍫', '🥂',
    ],
  },
  {
    id: 'party',
    label: 'Party',
    items: [
      '🎉', '🎊', '🎈', '🎁', '🎂', '🧁', '🍰', '🕯️', '🎆', '🎇',
      '✨', '🌟', '⭐', '💫', '🥂', '🍾', '🍻', '🍷', '🍹', '🍸',
      '🥳', '👑', '🎀', '🎗️', '🏆', '🥇', '🥈', '🥉', '🎖️', '🎯',
      '🎪', '🎭', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹', '🎸', '🎵',
      '🎶', '💃', '🕺', '🪩', '🪅', '🪆', '🎟️', '🎫', '🔮', '🪄',
    ],
  },
  {
    id: 'nature',
    label: 'Floral',
    items: [
      '🌸', '🌺', '🌻', '🌷', '🌼', '🌹', '🥀', '🪷', '💐', '🌿',
      '☘️', '🍀', '🍁', '🍂', '🍃', '🌱', '🪴', '🌲', '🌳', '🌴',
      '🌵', '🌾', '🦋', '🐝', '🐞', '🕊️', '🦚', '🦢', '🦩', '🐇',
      '☀️', '🌤️', '⛅', '🌈', '🌙', '🌜', '🌛', '🌚', '🌝', '⭐',
      '🌟', '💫', '✨', '☄️', '❄️', '☃️', '🌊', '💧', '🔥', '🫧',
    ],
  },
  {
    id: 'hands',
    label: 'People',
    items: [
      '👍', '👎', '👌', '🤌', '🤏', '✌️', '🤞', '🫰', '🤟', '🤘',
      '🤙', '👈', '👉', '👆', '👇', '☝️', '👋', '🤚', '🖐️', '✋',
      '🖖', '👏', '🙌', '🫶', '👐', '🤲', '🤝', '🙏', '💪', '🦾',
      '👶', '🧒', '👦', '👧', '🧑', '👨', '👩', '🧓', '👴', '👵',
      '👰', '🤵', '🤰', '🤱', '👼', '🎅', '🤶', '🎓', '👩‍🎓', '👨‍🎓',
    ],
  },
  {
    id: 'animals',
    label: 'Cute',
    items: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨',
      '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐥',
      '🐣', '🦆', '🦅', '🦉', '🦄', '🐴', '🐝', '🦋', '🐌', '🐞',
      '🐢', '🐠', '🐡', '🐬', '🐳', '🐋', '🦈', '🐙', '🦀', '🦩',
      '🦚', '🦜', '🦢', '🕊️', '🐾', '🧸', '🎀', '🎈', '🍭', '🍬',
    ],
  },
  {
    id: 'food',
    label: 'Food',
    items: [
      '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍒',
      '🍑', '🥭', '🍍', '🥥', '🥝', '🥑', '🥐', '🥯', '🥞', '🧇',
      '🍕', '🍔', '🍟', '🌭', '🍿', '🌮', '🍣', '🍜', '🍝', '🍦',
      '🍧', '🍨', '🍩', '🍪', '🎂', '🍰', '🧁', '🥧', '🍫', '🍬',
      '🍭', '🍯', '☕', '🍵', '🧋', '🥤', '🍷', '🥂', '🍾', '🍸',
    ],
  },
  {
    id: 'travel',
    label: 'Travel',
    items: [
      '✈️', '🛫', '🛬', '🚀', '🛸', '🚁', '🚗', '🚕', '🚌', '🏍️',
      '🚲', '🛵', '🚂', '🚢', '⛵', '🏖️', '🏝️', '🏜️', '🌋', '🏔️',
      '⛰️', '🏕️', '🏡', '🏠', '🏰', '🕌', '🛕', '⛪', '🗼', '🗽',
      '🎡', '🎢', '🎠', '🌅', '🌄', '🌇', '🌆', '🌃', '🌉', '📸',
      '📷', '🎥', '🧳', '🗺️', '🧭', '⛺', '⛱️', '🎒', '🕶️', '⛱️',
    ],
  },
  {
    id: 'symbols',
    label: 'Symbols',
    items: [
      '💯', '✨', '⭐', '🌟', '💫', '⚡', '🔥', '💥', '☀️', '🌙',
      '♾️', '✅', '☑️', '✔️', '❌', '❗', '❓', '‼️', '⁉️', '💡',
      '📌', '📍', '📎', '✂️', '🖋️', '✏️', '📝', '📅', '📆', '⏰',
      '🔔', '📣', '💬', '💭', '🗯️', '🎵', '🎶', '➕', '➖', '©️',
      '®️', '™️', '🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '🟤', '⚫',
    ],
  },
];

export const EMOJI_KEYWORDS: Record<string, string> = {
  '😀': 'smile happy grin', '😃': 'smile happy', '😄': 'smile laugh happy', '😁': 'grin happy', '😆': 'laugh',
  '😅': 'sweat laugh', '🤣': 'rofl laugh funny', '😂': 'cry laugh funny joy', '🙂': 'smile', '🙃': 'upside down',
  '😉': 'wink', '😊': 'blush smile happy warm', '😇': 'angel innocent', '🥰': 'love hearts cute adore',
  '😍': 'love heart eyes', '🤩': 'star wow excited', '😘': 'kiss love', '😗': 'kiss', '😚': 'kiss blush',
  '😙': 'kiss', '🥲': 'tear smile', '😋': 'yum delicious', '😛': 'tongue', '😜': 'wink tongue',
  '🤪': 'crazy goofy', '😝': 'tongue laugh', '🤑': 'money rich', '🤗': 'hug', '🤭': 'giggle shy',
  '🤫': 'shh quiet', '🤔': 'think hmm', '😎': 'cool sunglasses', '🥳': 'party celebrate birthday',
  '🥺': 'cute please eyes', '🥹': 'emotional happy tear', '😭': 'cry sad tears', '😱': 'shock omg',
  '❤️': 'heart red love', '🧡': 'heart orange love', '💛': 'heart yellow love', '💚': 'heart green love',
  '💙': 'heart blue love', '💜': 'heart purple love', '🖤': 'heart black love', '🤍': 'heart white love',
  '🤎': 'heart brown love', '🩷': 'heart pink love pastel', '🩵': 'heart light blue pastel love',
  '🩶': 'heart grey love', '💔': 'broken heart sad', '❣️': 'heart love', '💕': 'hearts love pink',
  '💞': 'hearts love', '💓': 'heartbeat love', '💗': 'growing heart pink love', '💖': 'sparkle heart love',
  '💘': 'cupid arrow heart love', '💝': 'gift heart love ribbon', '💟': 'heart decoration',
  '💋': 'kiss lips', '💌': 'love letter envelope', '💒': 'wedding church love', '💍': 'ring wedding engagement',
  '💎': 'diamond gem', '💐': 'bouquet flowers wedding', '🌹': 'rose red flower love', '🌷': 'tulip flower pink',
  '🌺': 'hibiscus flower', '🌸': 'cherry blossom sakura pink flower', '🫶': 'heart hands love',
  '💑': 'couple love', '👰': 'bride wedding', '🤵': 'groom wedding', '🧸': 'teddy bear cute',
  '🎀': 'ribbon bow pink cute', '🎉': 'party confetti celebrate', '🎊': 'party confetti',
  '🎈': 'balloon party birthday', '🎁': 'gift present birthday', '🎂': 'cake birthday celebrate',
  '🧁': 'cupcake sweet birthday', '🍰': 'cake slice dessert', '🕯️': 'candle birthday',
  '🎆': 'fireworks celebrate', '🎇': 'sparkler celebrate', '✨': 'sparkle shine magic',
  '🌟': 'star glow shine', '⭐': 'star yellow', '💫': 'dizzy sparkle star', '🥂': 'champagne toast wedding party',
  '🍾': 'champagne bottle party', '🍻': 'beer cheers', '🍷': 'wine drink', '🍹': 'cocktail drink',
  '👑': 'crown king queen royal gold', '🏆': 'trophy winner', '🎵': 'music note', '🎶': 'music notes',
  '💃': 'dance girl party', '🕺': 'dance boy party', '🌻': 'sunflower yellow flower', '🌼': 'daisy flower',
  '🥀': 'rose wilted', '🪷': 'lotus flower pink', '🌿': 'leaf herb sage green', '🍀': 'clover luck green',
  '🍁': 'maple leaf autumn', '🍂': 'fallen leaf autumn', '🍃': 'leaf wind', '🦋': 'butterfly cute pastel',
  '🐝': 'bee honey', '🐞': 'ladybug', '🕊️': 'dove peace wedding', '🦚': 'peacock', '🦢': 'swan',
  '🦩': 'flamingo pink', '🐇': 'rabbit bunny cute', '☀️': 'sun sunny', '🌈': 'rainbow pastel',
  '🌙': 'moon crescent night', '🌜': 'moon night', '🌛': 'moon night', '❄️': 'snowflake winter cold',
  '🌊': 'wave ocean sea', '🔥': 'fire hot lit', '🫧': 'bubbles', '👍': 'thumbs up ok good',
  '✌️': 'peace victory', '🤞': 'fingers crossed', '👏': 'clap applause', '🙌': 'hands celebrate',
  '🤝': 'handshake', '🙏': 'pray namaste thanks', '💪': 'strong muscle', '👶': 'baby cute',
  '🎓': 'graduation cap school', '🐶': 'dog puppy cute', '🐱': 'cat kitty cute', '🐰': 'bunny rabbit cute',
  '🐻': 'bear cute', '🐼': 'panda cute', '🐨': 'koala cute', '🦁': 'lion', '🦄': 'unicorn pastel',
  '🍓': 'strawberry fruit pink', '🍒': 'cherry fruit', '🍑': 'peach fruit', '🍕': 'pizza food',
  '🍔': 'burger food', '🍿': 'popcorn movie', '🍦': 'ice cream sweet', '🍩': 'donut sweet',
  '🍪': 'cookie sweet', '🍫': 'chocolate sweet', '🍬': 'candy sweet',
  '🍭': 'lollipop sweet', '☕': 'coffee cup warm', '🧋': 'boba tea cute', '✈️': 'plane travel trip',
  '🚀': 'rocket space', '🚗': 'car drive', '🏖️': 'beach vacation', '🏝️': 'island beach',
  '🏡': 'home house', '🏰': 'castle fairytale', '📸': 'camera photo flash', '📷': 'camera photo',
  '💯': 'hundred perfect', '⚡': 'lightning bolt', '✅': 'check done', '❌': 'cross no',
  '📌': 'pin', '📍': 'location pin', '✂️': 'scissors cut', '📅': 'calendar date', '🔔': 'bell',
  '💬': 'speech bubble chat', '💭': 'thought cloud',
};

export const CLIPART_CATEGORIES: Array<{ id: ClipArtItem['category'] | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pastel', label: 'Pastel' },
  { id: 'love', label: 'Love' },
  { id: 'floral', label: 'Floral' },
  { id: 'party', label: 'Party' },
  { id: 'frames', label: 'Accents' },
];

export const BUILTIN_CLIPARTS: ClipArtItem[] = [
  // Love
  {
    id: 'heart-gold-outline',
    name: 'Gold Heart',
    category: 'love',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fde68a"/>
            <stop offset="50%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#b45309"/>
          </linearGradient>
        </defs>
        <path d="M60 102C60 102 14 73 14 41C14 25 27 14 41 14C50 14 57 19 60 26C63 19 70 14 79 14C93 14 106 25 106 41C106 73 60 102 60 102Z" fill="url(#g)" stroke="#fef3c7" stroke-width="3"/>
      </svg>
    `),
  },
  {
    id: 'double-hearts',
    name: 'Double Hearts',
    category: 'love',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 120">
        <path d="M52 94C52 94 14 70 14 43C14 30 24 21 36 21C44 21 49 25 52 31C55 25 60 21 68 21C80 21 90 30 90 43C90 70 52 94 52 94Z" fill="#ec4899" stroke="#ffffff" stroke-width="3"/>
        <path d="M92 98C92 98 62 79 62 58C62 48 70 40 79 40C85 40 90 44 92 49C94 44 99 40 105 40C114 40 122 48 122 58C122 79 92 98 92 98Z" fill="#fb7185" stroke="#ffffff" stroke-width="3"/>
      </svg>
    `),
  },
  {
    id: 'wedding-rings',
    name: 'Wedding Rings',
    category: 'love',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 100">
        <circle cx="52" cy="54" r="28" fill="none" stroke="#f59e0b" stroke-width="9"/>
        <circle cx="52" cy="54" r="28" fill="none" stroke="#fef08a" stroke-width="2.5"/>
        <circle cx="88" cy="54" r="28" fill="none" stroke="#d97706" stroke-width="9"/>
        <circle cx="88" cy="54" r="28" fill="none" stroke="#fde68a" stroke-width="2.5"/>
        <polygon points="88,10 98,22 88,30 78,22" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="2"/>
      </svg>
    `),
  },
  {
    id: 'love-ribbon',
    name: 'Rose Ribbon',
    category: 'love',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 70">
        <polygon points="8,18 32,18 32,56 8,56 20,37" fill="#be185d"/>
        <polygon points="172,18 148,18 148,56 172,56 160,37" fill="#be185d"/>
        <rect x="26" y="10" width="128" height="40" rx="6" fill="#ec4899" stroke="#fbcfe8" stroke-width="2.5"/>
        <text x="90" y="37" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="22" font-weight="bold" fill="#ffffff">Forever</text>
      </svg>
    `),
  },
  // Floral
  {
    id: 'gold-corner',
    name: 'Gold Corner',
    category: 'floral',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <path d="M12 108V24C12 17 17 12 24 12H108" fill="none" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
        <path d="M24 92V32C24 27 27 24 32 24H92" fill="none" stroke="#fde68a" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="24" cy="24" r="6" fill="#fef08a" stroke="#b45309" stroke-width="2"/>
        <path d="M12 58C26 58 34 46 34 34" fill="none" stroke="#f59e0b" stroke-width="3"/>
        <path d="M58 12C58 26 46 34 34 34" fill="none" stroke="#f59e0b" stroke-width="3"/>
      </svg>
    `),
  },
  {
    id: 'leaf-sprig',
    name: 'Leaf Sprig',
    category: 'floral',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 80">
        <path d="M12 62Q65 20 128 24" fill="none" stroke="#15803d" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="42" cy="36" rx="14" ry="7" transform="rotate(-38 42 36)" fill="#4ade80" stroke="#166534" stroke-width="1.5"/>
        <ellipse cx="56" cy="52" rx="14" ry="7" transform="rotate(18 56 52)" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
        <ellipse cx="78" cy="24" rx="13" ry="6.5" transform="rotate(-28 78 24)" fill="#86efac" stroke="#166534" stroke-width="1.5"/>
        <ellipse cx="94" cy="40" rx="13" ry="6.5" transform="rotate(24 94 40)" fill="#4ade80" stroke="#166534" stroke-width="1.5"/>
        <ellipse cx="116" cy="22" rx="12" ry="6" transform="rotate(-8 116 22)" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
      </svg>
    `),
  },
  {
    id: 'blossom-flower',
    name: 'Blossom',
    category: 'floral',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <g transform="translate(60 60)">
          <ellipse rx="16" ry="30" cy="-22" fill="#f9a8d4" stroke="#ec4899" stroke-width="2"/>
          <ellipse rx="16" ry="30" cy="-22" fill="#f9a8d4" stroke="#ec4899" stroke-width="2" transform="rotate(72)"/>
          <ellipse rx="16" ry="30" cy="-22" fill="#f9a8d4" stroke="#ec4899" stroke-width="2" transform="rotate(144)"/>
          <ellipse rx="16" ry="30" cy="-22" fill="#f9a8d4" stroke="#ec4899" stroke-width="2" transform="rotate(216)"/>
          <ellipse rx="16" ry="30" cy="-22" fill="#f9a8d4" stroke="#ec4899" stroke-width="2" transform="rotate(288)"/>
          <circle r="13" fill="#fde047" stroke="#f59e0b" stroke-width="2.5"/>
        </g>
      </svg>
    `),
  },
  {
    id: 'sparkle-cluster',
    name: 'Sparkles',
    category: 'floral',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <path d="M52 12L60 44L92 52L60 60L52 92L44 60L12 52L44 44Z" fill="#fde047" stroke="#ffffff" stroke-width="2.5"/>
        <path d="M92 72L96 86L110 90L96 94L92 108L88 94L74 90L88 86Z" fill="#fef08a"/>
        <path d="M94 14L97 23L106 26L97 29L94 38L91 29L82 26L91 23Z" fill="#ffffff"/>
      </svg>
    `),
  },
  // Party
  {
    id: 'balloons-trio',
    name: 'Balloons',
    category: 'party',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
        <path d="M35 76Q45 104 58 128M60 66Q60 98 60 128M85 76Q75 104 62 128" fill="none" stroke="#e4e4e7" stroke-width="2"/>
        <ellipse cx="35" cy="48" rx="20" ry="26" fill="#38bdf8" stroke="#ffffff" stroke-width="2"/>
        <ellipse cx="85" cy="48" rx="20" ry="26" fill="#fb7185" stroke="#ffffff" stroke-width="2"/>
        <ellipse cx="60" cy="38" rx="22" ry="28" fill="#facc15" stroke="#ffffff" stroke-width="2"/>
        <ellipse cx="52" cy="27" rx="5" ry="9" transform="rotate(-20 52 27)" fill="#fef9c3" opacity="0.8"/>
      </svg>
    `),
  },
  {
    id: 'royal-crown',
    name: 'Gold Crown',
    category: 'party',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 100">
        <path d="M16 76L24 28L52 52L70 16L88 52L116 28L124 76Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="3" stroke-linejoin="round"/>
        <rect x="16" y="74" width="108" height="12" rx="4" fill="#d97706" stroke="#fef3c7" stroke-width="2"/>
        <circle cx="24" cy="24" r="6" fill="#fde047"/>
        <circle cx="70" cy="14" r="7" fill="#fef08a"/>
        <circle cx="116" cy="24" r="6" fill="#fde047"/>
        <circle cx="70" cy="64" r="5" fill="#ec4899"/>
      </svg>
    `),
  },
  {
    id: 'celebration-badge',
    name: 'Gold Star',
    category: 'party',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <polygon points="60,8 75,41 111,45 84,69 91,105 60,87 29,105 36,69 9,45 45,41" fill="#facc15" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
      </svg>
    `),
  },
  {
    id: 'bunting-flags',
    name: 'Party Flags',
    category: 'party',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 70">
        <path d="M6 12Q110 38 214 12" fill="none" stroke="#ffffff" stroke-width="3"/>
        <polygon points="20,16 52,22 32,54" fill="#f43f5e"/>
        <polygon points="56,22 88,26 70,60" fill="#facc15"/>
        <polygon points="94,26 126,26 110,62" fill="#38bdf8"/>
        <polygon points="132,26 164,22 150,60" fill="#a855f7"/>
        <polygon points="168,22 200,16 188,54" fill="#10b981"/>
      </svg>
    `),
  },
  // Frames & Accents
  {
    id: 'washi-tape',
    name: 'Photo Tape',
    category: 'frames',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 50">
        <polygon points="6,10 132,6 136,42 10,46" fill="#fef3c7" fill-opacity="0.82" stroke="#fcd34d" stroke-width="2"/>
        <line x1="20" y1="20" x2="120" y2="18" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.5"/>
        <line x1="22" y1="32" x2="122" y2="30" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.5"/>
      </svg>
    `),
  },
  {
    id: 'wax-seal',
    name: 'Wax Seal',
    category: 'frames',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="46" fill="#be123c" stroke="#fda4af" stroke-width="3"/>
        <circle cx="60" cy="60" r="35" fill="none" stroke="#881337" stroke-width="4"/>
        <path d="M60 79C60 79 39 66 39 51C39 44 45 39 51 39C55 39 58 41 60 45C62 41 65 39 69 39C75 39 81 44 81 51C81 66 60 79 60 79Z" fill="#fecdd3"/>
      </svg>
    `),
  },
  {
    id: 'wreath-circle',
    name: 'Gold Wreath',
    category: 'frames',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
        <circle cx="80" cy="80" r="62" fill="none" stroke="#f59e0b" stroke-width="3.5"/>
        <circle cx="80" cy="80" r="56" fill="none" stroke="#fde68a" stroke-width="1.8" stroke-dasharray="8 6"/>
        <circle cx="80" cy="18" r="5" fill="#fef08a"/>
        <circle cx="80" cy="142" r="5" fill="#fef08a"/>
        <circle cx="18" cy="80" r="5" fill="#fef08a"/>
        <circle cx="142" cy="80" r="5" fill="#fef08a"/>
      </svg>
    `),
  },
  {
    id: 'best-memories-ribbon',
    name: 'Memories Tag',
    category: 'frames',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 64">
        <rect x="6" y="8" width="178" height="48" rx="24" fill="#18181b" fill-opacity="0.88" stroke="#f59e0b" stroke-width="3"/>
        <text x="95" y="39" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="bold" fill="#fef3c7" letter-spacing="1">Best Memories</text>
      </svg>
    `),
  },
  // Aesthetic Pastel Pack
  {
    id: 'pastel-coquette-bow',
    name: 'Blush Bow',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 110">
        <path d="M70 50C58 24 22 18 18 42C15 62 48 64 70 52Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M70 50C82 24 118 18 122 42C125 62 92 64 70 52Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M62 54C46 72 34 86 24 98L42 94L50 100C56 86 64 70 70 56Z" fill="#f9a8d4" stroke="#ec4899" stroke-width="2" stroke-linejoin="round"/>
        <path d="M78 54C94 72 106 86 116 98L98 94L90 100C84 86 76 70 70 56Z" fill="#f9a8d4" stroke="#ec4899" stroke-width="2" stroke-linejoin="round"/>
        <ellipse cx="70" cy="50" rx="11" ry="10" fill="#fce7f3" stroke="#f472b6" stroke-width="2.5"/>
        <path d="M32 41C42 36 53 40 60 47" fill="none" stroke="#fff1f2" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M108 41C98 36 87 40 80 47" fill="none" stroke="#fff1f2" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'pastel-rainbow',
    name: 'Soft Rainbow',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100">
        <path d="M18 86A62 62 0 0 1 142 86" fill="none" stroke="#f5b7b1" stroke-width="11" stroke-linecap="round"/>
        <path d="M30 86A50 50 0 0 1 130 86" fill="none" stroke="#fde2b8" stroke-width="11" stroke-linecap="round"/>
        <path d="M42 86A38 38 0 0 1 118 86" fill="none" stroke="#c7e2c9" stroke-width="11" stroke-linecap="round"/>
        <path d="M54 86A26 26 0 0 1 106 86" fill="none" stroke="#d9ccf2" stroke-width="11" stroke-linecap="round"/>
        <path d="M66 86A14 14 0 0 1 94 86" fill="none" stroke="#c7e3f7" stroke-width="10" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'pastel-butterfly',
    name: 'Lavender Moth',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 110">
        <path d="M70 54C52 14 14 18 18 48C21 66 48 64 70 56Z" fill="#ddd6fe" stroke="#a78bfa" stroke-width="2.2"/>
        <path d="M70 54C88 14 126 18 122 48C119 66 92 64 70 56Z" fill="#ddd6fe" stroke="#a78bfa" stroke-width="2.2"/>
        <path d="M70 58C46 62 28 78 36 92C44 104 66 88 70 64Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="2.2"/>
        <path d="M70 58C94 62 112 78 104 92C96 104 74 88 70 64Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="2.2"/>
        <ellipse cx="42" cy="40" rx="7" ry="5" fill="#fef3c7" opacity="0.85"/>
        <ellipse cx="98" cy="40" rx="7" ry="5" fill="#fef3c7" opacity="0.85"/>
        <rect x="67" y="34" width="6" height="44" rx="3" fill="#6d28d9" opacity="0.65"/>
        <path d="M68 35Q58 20 52 18M72 35Q82 20 88 18" fill="none" stroke="#8b5cf6" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'pastel-moon-stars',
    name: 'Dreamy Moon',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 130">
        <path d="M78 18A46 46 0 1 0 108 92A37 37 0 1 1 78 18Z" fill="#fef3c7" stroke="#f5c97a" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M90 36L93 45L102 48L93 51L90 60L87 51L78 48L87 45Z" fill="#ddd6fe" stroke="#c4b5fd" stroke-width="1.5"/>
        <path d="M108 62L110 67L115 69L110 71L108 76L106 71L101 69L106 67Z" fill="#fbcfe8"/>
        <circle cx="84" cy="24" r="3" fill="#fde68a"/>
        <circle cx="112" cy="44" r="2.5" fill="#bae6fd"/>
      </svg>
    `),
  },
  {
    id: 'pastel-cloud',
    name: 'Soft Cloud',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100">
        <path d="M36 78H126A22 22 0 0 0 124 34A26 26 0 0 0 74 28A20 20 0 0 0 38 42A18 18 0 0 0 36 78Z" fill="#f0f9ff" stroke="#bae6fd" stroke-width="3" stroke-linejoin="round"/>
        <path d="M56 76Q64 88 56 94M80 76Q88 88 80 94M104 76Q112 88 104 94" fill="none" stroke="#fbcfe8" stroke-width="3" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'pastel-tulips',
    name: 'Peach Tulips',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
        <path d="M52 128Q50 86 44 52" fill="none" stroke="#86ab89" stroke-width="4" stroke-linecap="round"/>
        <path d="M68 128Q72 90 80 58" fill="none" stroke="#86ab89" stroke-width="4" stroke-linecap="round"/>
        <path d="M50 112Q22 98 20 72Q42 82 52 106Z" fill="#b7d3b8" stroke="#7da37f" stroke-width="1.8"/>
        <path d="M70 110Q96 98 100 72Q78 82 68 104Z" fill="#a5c9a7" stroke="#7da37f" stroke-width="1.8"/>
        <path d="M28 48C24 28 34 18 44 30C52 16 64 26 60 48C56 62 32 62 28 48Z" fill="#fed7aa" stroke="#fb923c" stroke-width="2"/>
        <path d="M64 56C60 36 70 28 80 38C88 26 100 36 96 56C92 70 68 70 64 56Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="2"/>
      </svg>
    `),
  },
  {
    id: 'pastel-lavender-sprig',
    name: 'Lavender',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">
        <path d="M48 130Q50 78 52 18" fill="none" stroke="#8fa892" stroke-width="3.5" stroke-linecap="round"/>
        <ellipse cx="44" cy="30" rx="7" ry="11" transform="rotate(-22 44 30)" fill="#c4b5fd"/>
        <ellipse cx="60" cy="34" rx="7" ry="11" transform="rotate(22 60 34)" fill="#ddd6fe"/>
        <ellipse cx="42" cy="50" rx="8" ry="11" transform="rotate(-26 42 50)" fill="#a78bfa"/>
        <ellipse cx="60" cy="54" rx="8" ry="11" transform="rotate(26 60 54)" fill="#c4b5fd"/>
        <ellipse cx="40" cy="70" rx="8" ry="11" transform="rotate(-24 40 70)" fill="#ddd6fe"/>
        <ellipse cx="60" cy="74" rx="8" ry="11" transform="rotate(24 60 74)" fill="#a78bfa"/>
        <ellipse cx="51" cy="18" rx="6" ry="10" fill="#e9d5ff"/>
        <path d="M49 102Q32 96 26 84M50 112Q68 106 74 92" fill="none" stroke="#8fa892" stroke-width="3" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'pastel-eucalyptus',
    name: 'Sage Leaves',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
        <path d="M58 132Q54 74 62 16" fill="none" stroke="#7c9a82" stroke-width="3" stroke-linecap="round"/>
        <circle cx="42" cy="100" r="14" fill="#d1e2d4" stroke="#8fa893" stroke-width="1.8"/>
        <circle cx="74" cy="92" r="13" fill="#c2d9c6" stroke="#8fa893" stroke-width="1.8"/>
        <circle cx="40" cy="68" r="13" fill="#c2d9c6" stroke="#8fa893" stroke-width="1.8"/>
        <circle cx="76" cy="60" r="12" fill="#d1e2d4" stroke="#8fa893" stroke-width="1.8"/>
        <circle cx="45" cy="40" r="11" fill="#dbe8dd" stroke="#8fa893" stroke-width="1.8"/>
        <circle cx="72" cy="32" r="10" fill="#d1e2d4" stroke="#8fa893" stroke-width="1.8"/>
        <circle cx="62" cy="16" r="9" fill="#e5efe7" stroke="#8fa893" stroke-width="1.8"/>
      </svg>
    `),
  },
  {
    id: 'pastel-daisies',
    name: 'Cream Daisies',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 110">
        <g transform="translate(46 58)">
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(45)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(90)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(135)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(180)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(225)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(270)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(315)"/>
          <circle r="10" fill="#fde68a" stroke="#f5c97a" stroke-width="1.5"/>
        </g>
        <g transform="translate(98 42) scale(0.75)">
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(60)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(120)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(180)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(240)"/>
          <ellipse rx="7" ry="18" cy="-16" fill="#fffdf7" stroke="#e7e5e4" stroke-width="1.5" transform="rotate(300)"/>
          <circle r="10" fill="#fed7aa" stroke="#fdba74" stroke-width="1.5"/>
        </g>
      </svg>
    `),
  },
  {
    id: 'pastel-blush-tape',
    name: 'Blush Tape',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 48">
        <polygon points="8,8 152,5 156,42 4,44" fill="#fce7f3" fill-opacity="0.82" stroke="#f9a8d4" stroke-width="1.5"/>
        <circle cx="28" cy="24" r="3.5" fill="#f472b6" opacity="0.5"/>
        <circle cx="58" cy="18" r="3" fill="#c4b5fd" opacity="0.6"/>
        <circle cx="84" cy="28" r="4" fill="#fbcfe8" opacity="0.9"/>
        <circle cx="110" cy="19" r="3.5" fill="#f9a8d4" opacity="0.65"/>
        <circle cx="136" cy="27" r="3" fill="#fde68a" opacity="0.8"/>
      </svg>
    `),
  },
  {
    id: 'pastel-sage-tape',
    name: 'Sage Tape',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 48">
        <polygon points="6,7 154,9 152,43 8,41" fill="#dcfce7" fill-opacity="0.78" stroke="#86efac" stroke-width="1.5"/>
        <path d="M18 8L32 42M46 8L60 42M74 8L88 42M102 8L116 42M130 8L144 42" stroke="#86efac" stroke-width="6" opacity="0.35"/>
      </svg>
    `),
  },
  {
    id: 'pastel-envelope',
    name: 'Love Letter',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 104">
        <rect x="12" y="18" width="116" height="74" rx="10" fill="#fef3c7" fill-opacity="0.95" stroke="#eab308" stroke-width="2" stroke-opacity="0.45"/>
        <path d="M16 24L70 62L124 24" fill="none" stroke="#eab308" stroke-width="2.2" stroke-opacity="0.55" stroke-linejoin="round"/>
        <path d="M16 86L56 54M124 86L84 54" fill="none" stroke="#eab308" stroke-width="1.8" stroke-opacity="0.35"/>
        <path d="M70 72C70 72 56 63 56 54C56 49 60 45 64 45C67 45 69 47 70 49C71 47 73 45 76 45C80 45 84 49 84 54C84 63 70 72 70 72Z" fill="#f9a8d4" stroke="#ec4899" stroke-width="1.8"/>
      </svg>
    `),
  },
  {
    id: 'pastel-twinkles',
    name: 'Soft Twinkles',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <path d="M46 14L52 40L78 46L52 52L46 78L40 52L14 46L40 40Z" fill="#fef3c7" stroke="#f5d08a" stroke-width="2" stroke-linejoin="round"/>
        <path d="M88 64L92 78L106 82L92 86L88 100L84 86L70 82L84 78Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M88 18L91 27L100 30L91 33L88 42L85 33L76 30L85 27Z" fill="#ddd6fe" stroke="#c4b5fd" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>
    `),
  },
  {
    id: 'pastel-confetti',
    name: 'Pastel Dots',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
        <circle cx="28" cy="26" r="8" fill="#fbcfe8"/>
        <circle cx="64" cy="18" r="6" fill="#ddd6fe"/>
        <circle cx="104" cy="28" r="9" fill="#fde68a"/>
        <circle cx="138" cy="22" r="6" fill="#bae6fd"/>
        <circle cx="44" cy="60" r="10" fill="#bbf7d0"/>
        <circle cx="84" cy="54" r="7" fill="#fed7aa"/>
        <circle cx="122" cy="66" r="8" fill="#fbcfe8"/>
        <circle cx="24" cy="88" r="6" fill="#ddd6fe"/>
        <circle cx="70" cy="88" r="9" fill="#bae6fd"/>
        <circle cx="140" cy="90" r="7" fill="#fde68a"/>
      </svg>
    `),
  },
  {
    id: 'pastel-scallop-tag',
    name: 'Sweet Tag',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 76">
        <rect x="8" y="10" width="164" height="56" rx="28" fill="#fff1f2" stroke="#f9a8d4" stroke-width="3"/>
        <rect x="15" y="17" width="150" height="42" rx="21" fill="none" stroke="#fbcfe8" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="90" y="44" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="20" fill="#be185d">Sweet Days</text>
      </svg>
    `),
  },
  {
    id: 'pastel-heart-stamp',
    name: 'Pastel Stamp',
    category: 'pastel',
    svgDataUrl: toSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
        <rect x="12" y="12" width="96" height="116" rx="6" fill="#fffbf5" stroke="#d8b4fe" stroke-width="5" stroke-dasharray="6 5"/>
        <rect x="24" y="24" width="72" height="92" rx="4" fill="#f3e8ff"/>
        <path d="M60 88C60 88 38 73 38 56C38 48 44 43 51 43C55 43 58 46 60 50C62 46 65 43 69 43C76 43 82 48 82 56C82 73 60 88 60 88Z" fill="#f9a8d4" stroke="#f472b6" stroke-width="2"/>
      </svg>
    `),
  },
];
