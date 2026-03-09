const ffmpeg = require('ffmpeg-static');
const { execSync } = require('child_process');

console.log('Using ffmpeg from', ffmpeg);
try {
    execSync(`"${ffmpeg}" -i C:\\Users\\SRI\\Documents\\Projects\\arduino-forsk\\CLENCY.mp4 -vf "fps=15,scale=96:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -loop 0 -y C:\\Users\\SRI\\Documents\\Projects\\arduino-forsk\\arduino-ide-ai-assistant\\arduino-ide-extension\\src\\browser\\icons\\clency.gif`, { stdio: 'inherit' });
    console.log('Conversion successful.');
} catch (error) {
    console.error('Error during conversion', error);
}
