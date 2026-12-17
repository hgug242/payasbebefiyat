// Vişne Caddesi'ndeki firmalar (ilk açılışta veritabanına eklenir)
export const FIRMA_LISTESI = [
  ['Payas Bebe', 'Vişne Cd. No:193', true, 'https://www.payasbebe.com'],
  ['Babexi', 'Vişne Cd. No:183'],
  ['Malkoç Bebe', 'Vişne Cd. No:188/a'],
  ['Zeydan Kids', 'Vişne Cd.'],
  ['Çiçek Bebe', 'Vişne Cd. No:209'],
  ['Vişne Bebe', 'Vişne Cd. No:144'],
  ['Aydınlar Tekstil', 'Vişne Cd. No:131'],
  ['Selen Bebe', 'Vişne Cd. No:202'],
  ['Minice Tekstil', 'Vişne Cd. No:188'],
  ['Yağmur Bebe', 'Vişne Cd. No:206'],
  ['Baby Center', 'Vişne Cd. No:104/a'],
  ['Görkem Bebe', 'Vişne Cd.'],
  ['Eriş Bebe', '1. Kervan Sk. No:30'],
  ['Çocux Midimod', 'Akasya Sk. No:51'],
  ['Bebiço Kids', 'Vişne Cd.'],
  ['Ecoo Baby', 'Vişne Cd.'],
  ['Beniz Kids', 'Vişne Cd.'],
  ['Kahraman Bebe', 'Vişne Cd.'],
  ['Babyline', 'Vişne Cd.'],
  ['Özlem Bebe', 'Vişne Cd.'],
  ['Missi Baby', 'Vatan Cd. No:74/a']
];

export function yeniFirma(alanlar, id) {
  return {
    id,
    ad: '',
    adres: '',
    bizim: false,
    siteAdresi: '',
    girisGerekli: true,
    girisAdresi: '',
    listeAdresleri: [],
    secici: { kart: '', ad: '', fiyat: '', link: '', resim: '', sonraki: '' },
    maxSayfa: 30,
    kullanici: '',
    sifre: '',
    oturum: null,
    girisSecici: { kullanici: '', sifre: '', buton: '' },
    durum: 'bekliyor', // bekliyor | sirada | bagli | dustu | hata
    mesaj: '',
    sonGiris: null,
    sonTarama: null,
    urunSayisi: 0,
    aktif: true,
    ...alanlar
  };
}
