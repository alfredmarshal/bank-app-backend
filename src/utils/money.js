// ₦1 = 100 kobo. We store kobo as whole numbers.
const nairaToKobo = (naira) => Math.round(Number(naira) * 100);

const koboToNaira = (kobo) => kobo / 100;

export { nairaToKobo, koboToNaira };
