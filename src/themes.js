export const themes = {
  toji: {
    name: 'Toji', character: 'Toji Fushiguro', gender: 'Male',
    icon: '/repform-toji-192.png', touchIcon: '/repform-toji-180.png', manifest: '/repform.webmanifest',
    image: 'https://i.pinimg.com/736x/22/3c/36/223c3639b05580e1c69027a63a718ce5.jpg',
    source: 'https://in.pinterest.com/pin/948992952730454575/',
  },
  maki: {
    name: 'Maki', character: 'Maki Zenin', gender: 'Female',
    icon: '/repform-maki-192.png', touchIcon: '/repform-maki-180.png', manifest: '/repform-maki.webmanifest',
    image: 'https://i.pinimg.com/originals/82/80/77/828077ea049df77718d504d39f7e7ff9.jpg',
    source: 'https://www.pinterest.com/pin/maki-zenin--698339485991415579/',
  },
};

export const themeId = (choice) => choice === 'maki' ? 'maki' : 'toji';
export const themeStorageKey = (userId) => `repform.theme.${userId || 'guest'}`;

export function applyThemeIcon(theme) {
  document.querySelector('link[rel="icon"]').href = theme.icon;
  document.querySelector('link[rel="apple-touch-icon"]').href = theme.touchIcon;
  document.querySelector('link[rel="manifest"]').href = theme.manifest;
}
