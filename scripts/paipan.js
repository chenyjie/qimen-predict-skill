#!/usr/bin/env node
'use strict';
/* ============================================================
 * 奇门遁甲排盘算法（拆补法）· 独立 Node.js 脚本
 * 依据：张志春《神奇之门》排盘规则
 * 用法：node paipan.js [YYYY-MM-DD HH:mm]
 *   不传参数则用当前时间（东八区）
 * 输出：JSON 格式的完整盘面数据
 * ============================================================ */

const GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const BUYI = ['戊','己','庚','辛','壬','癸','丁','丙','乙'];
const XUNYI = ['戊','己','庚','辛','壬','癸'];
const STARS = ['天英','天芮','天柱','天心','天蓬','天任','天冲','天辅'];
const DOORS = ['景门','死门','惊门','开门','休门','生门','伤门','杜门'];
const SPIRITS_YANG = ['值符','螣蛇','太阴','六合','白虎','玄武','九地','九天'];
const SPIRITS_YIN  = ['值符','九天','九地','玄武','白虎','六合','太阴','螣蛇'];
const LOU2P = [0,4,1,6,7,1,3,2,5,0];
const PALACE_NAMES = ['离九','坤二','兑七','乾六','坎一','艮八','震三','巽四'];
const PALACE_GUA = ['离','坤','兑','乾','坎','艮','震','巽'];
const PALACE_WUXING = ['火','土','金','金','水','土','木','木'];

/* 二十四节气 */
const TERMS = [
  { n:'冬至', lon:270, yin:false, ju:[1,7,4] }, { n:'小寒', lon:285, yin:false, ju:[2,8,5] },
  { n:'大寒', lon:300, yin:false, ju:[3,9,6] }, { n:'立春', lon:315, yin:false, ju:[8,5,2] },
  { n:'雨水', lon:330, yin:false, ju:[9,6,3] }, { n:'惊蛰', lon:345, yin:false, ju:[1,7,4] },
  { n:'春分', lon:0,   yin:false, ju:[3,9,6] }, { n:'清明', lon:15,  yin:false, ju:[4,1,7] },
  { n:'谷雨', lon:30,  yin:false, ju:[5,2,8] }, { n:'立夏', lon:45,  yin:false, ju:[4,1,7] },
  { n:'小满', lon:60,  yin:false, ju:[5,2,8] }, { n:'芒种', lon:75,  yin:false, ju:[6,3,9] },
  { n:'夏至', lon:90,  yin:true,  ju:[9,3,6] }, { n:'小暑', lon:105, yin:true,  ju:[8,2,5] },
  { n:'大暑', lon:120, yin:true,  ju:[7,1,4] }, { n:'立秋', lon:135, yin:true,  ju:[2,5,8] },
  { n:'处暑', lon:150, yin:true,  ju:[1,4,7] }, { n:'白露', lon:165, yin:true,  ju:[9,3,6] },
  { n:'秋分', lon:180, yin:true,  ju:[7,1,4] }, { n:'寒露', lon:195, yin:true,  ju:[6,9,3] },
  { n:'霜降', lon:210, yin:true,  ju:[5,8,2] }, { n:'立冬', lon:225, yin:true,  ju:[6,9,3] },
  { n:'小雪', lon:240, yin:true,  ju:[5,8,2] }, { n:'大雪', lon:255, yin:true,  ju:[4,7,1] },
];
const TERM_GUESS = { 0:[3,20],15:[4,5],30:[4,20],45:[5,5],60:[5,21],75:[6,5],90:[6,21],
  105:[7,7],120:[7,22],135:[8,7],150:[8,23],165:[9,7],180:[9,23],195:[10,8],210:[10,23],
  225:[11,7],240:[11,22],255:[12,7],270:[12,21],285:[1,5],300:[1,20],315:[2,4],330:[2,19],345:[3,5] };

/* 公历 → 儒略日 */
function toJD(y,m,d,h,mi){
  if(m<=2){ y--; m+=12; }
  const A = Math.floor(y/100), B = 2 - A + Math.floor(A/4);
  return Math.floor(365.25*(y+4716)) + Math.floor(30.6001*(m+1)) + d + B - 1524.5 + (h + mi/60)/24;
}

/* 太阳视黄经（Meeus 简化式） */
function sunLon(jd){
  const T = (jd - 2451545.0)/36525;
  const L0 = 280.46646 + 36000.76983*T + 0.0003032*T*T;
  const M = (357.52911 + 35999.05029*T - 0.0001537*T*T)*Math.PI/180;
  const C = (1.914602 - 0.004817*T - 0.000014*T*T)*Math.sin(M)
          + (0.019993 - 0.000101*T)*Math.sin(2*M)
          + 0.000289*Math.sin(3*M);
  const om = (125.04 - 1934.136*T)*Math.PI/180;
  let lon = L0 + C - 0.00569 - 0.00478*Math.sin(om);
  lon %= 360; if(lon<0) lon += 360;
  return lon;
}

/* 某年某节气交节时刻（儒略日，东八区） */
function termTime(year, lon){
  const g = TERM_GUESS[lon];
  let a = toJD(year, g[0], g[1]-6, 0, 0), b = toJD(year, g[0], g[1]+6, 0, 0);
  for(let i=0;i<80;i++){
    const mid = (a+b)/2;
    let d = (sunLon(mid) - lon) % 360; if(d<0) d += 360;
    if(d <= 180) b = mid; else a = mid;
  }
  return (a+b)/2 + 8/24;
}

/* 给定时刻所处节气 */
function currentTerm(jd, year){
  const list = [];
  for(let y=year-1; y<=year+1; y++){
    TERMS.forEach(t=> list.push({ n:t.n, yin:t.yin, ju:t.ju, jd:termTime(y, t.lon) }));
  }
  list.sort((a,b)=>a.jd-b.jd);
  let cur = list[0];
  for(const t of list){ if(t.jd <= jd) cur = t; else break; }
  return cur;
}

/* 日干支序数（0=甲子） */
function dayGanzhi(y,m,d){
  if(m<=2){ y--; m+=12; }
  const c = Math.floor(y/100), yy = y%100;
  let g = Math.floor(c/4) - 16*c + 5*yy + Math.floor(yy/4) + 30*m + Math.floor(0.6*(m+1)) + d - 23;
  return ((g - 1) % 60 + 60) % 60;
}

/* 时辰地支 */
function hourBranch(h){ return Math.floor(((h + 1) % 24) / 2); }

/* 时干支（五鼠遁） */
function hourGanzhi(dayGan, hb){
  const gan = ((dayGan*2) % 10 + hb) % 10;
  let n = (6*(gan+1) - 5*(hb+1)) % 60; if(n <= 0) n += 60;
  return { gan, zhi:hb, idx:n-1 };
}

/* 地盘布仪 */
function layoutEarth(ju, yin){
  const palace = new Array(10).fill('');
  let pos = ju;
  for(const g of BUYI){
    palace[pos] = g;
    pos = yin ? (pos + 7) % 9 + 1 : pos % 9 + 1;
  }
  return palace;
}

/* 十干克应数据 */
const GAN_KEY = {
  '戊戊':'甲甲比肩，名谓伏吟。遇此，凡事不利，道路闭塞，以守为好。',
  '戊乙':'甲乙会合，因甲乙均位于东方青龙之位，所以叫青龙和会，门吉事也吉，门凶事也凶。',
  '戊丙':'因青龙甲木生助丙火，故为青龙返首，为事所谋，大吉大利。若逢迫墓击刑，吉事成凶。',
  '戊丁':'因甲木青龙生助丁火，故为青龙耀明，宜见上级领导、贵人、求功名，为事吉利。若值墓迫，招惹是非。',
  '戊己':'因为戊为戊土之墓，故为贵人入狱，公私皆不利。',
  '戊庚':'因值符甲最怕庚金克杀，故为值符飞宫，吉事不吉，凶事更凶，求财没利益，测病也主凶。同时，甲庚相冲，飞宫也主换地方。',
  '戊辛':'因辛金克甲木，子午相冲，故为青龙折足，吉门有生助，尚能谋事，若逢凶门，主招灾、失财或有足疾、折伤。',
  '戊壬':'因壬为天牢，甲为青龙，故为青龙入天牢，凡阴阳事皆不吉利。',
  '戊癸':'因甲为青龙，癸为天网，又为华盖，故为青龙华盖，又戊癸相合，故逢吉门为吉，可招福临门。逢凶门者事多不利，为凶。',
  '乙戊':'乙木克戊土，为阴害阳门，利于阴人、阴事，不利阳人、阳事，门吉尚可谋为，门凶、门迫则破财伤人。',
  '乙乙':'乙乙比肩，为日奇伏吟，不宜见上层领导、贵人，不宜求名求利，只宜安分守己为吉。',
  '乙丙':'乙木生丙火，为奇仪顺遂，吉星迁官晋职，凶星夫妻反目离别。',
  '乙丁':'为奇仪相佐，最利文书、考试，百事可为。',
  '乙己':'因戊为乙木之墓，故为日奇入墓，被土暗昧，门凶事必凶，得生、开二吉门为地遁。',
  '乙庚':'庚金克刑乙木，故为日奇被刑，为争讼财产，夫妻怀有私意。',
  '乙辛':'乙为青龙，辛为白虎，乙木被辛金冲克而逃，故为青龙逃走，人亡财破，奴仆拐带，六畜皆伤。测婚为女逃男。',
  '乙壬':'为日奇入地，尊卑悖乱，官讼是非，有人谋害之事。',
  '乙癸':'为华盖逢星，遁迹修道，隐匿藏形，躲灾避难为吉。',
  '丙戊':'甲为丙火之母，丙火回到母亲身边，好似飞鸟归巢，故名鸟跌穴，百事吉，事业可为，可谋大事。',
  '丙乙':'为日月并行，公谋私为皆为吉。',
  '丙丙':'为月奇悖师，文书逼迫，破耗遗失。主单据票证不明遗失。',
  '丙丁':'为星奇朱雀，贵人文书吉利，常人平静安乐，得三吉门为天通。',
  '丙己':'因丙火入戌墓，故为火悖入刑，囚人刑杖，文书不行，吉门得吉，凶门转凶。',
  '丙庚':'为荧入太白，门户破败，盗贼耗失，事业亦凶。',
  '丙辛':'因丙辛相合，故为谋事能成，为疾病人不凶。',
  '丙壬':'为火入天罗，壬水冲克丙火，故为客不利，是非颇多。',
  '丙癸':'为华盖悖师，阴人害事，灾祸频生。',
  '丁戊':'为青龙转光，官人升迁，常人威昌。',
  '丁乙':'为人遁吉格，贵人加官晋爵，常人婚姻财帛有喜。',
  '丁丙':'为星随月转，贵人越级高升，常人乐极生悲，要忍。',
  '丁丁':'为星奇入太阴，文书证件即至，喜事从心，万事如意。',
  '丁己':'因戌为火库，己为勾陈，故为火入勾陈，奸私仇冤，事因女人。',
  '丁庚':'丁为文书，庚为阻隔之神，故为文书阻隔，行人必归。',
  '丁辛':'为朱雀入狱，罪人释囚，官人失位。',
  '丁壬':'因丁壬相合，故主贵人恩诏，讼狱公平。测婚多为苟合。',
  '丁癸':'癸水冲克丁火，为朱雀投江，文书口舌是非，经官动府，词讼不利，音信沉溺不到。',
  '己戊':'因戌为犬，甲为龙，故为犬遇青龙，门吉为谋望遂意，上人见喜；若门凶，枉费心机。',
  '己乙':'因戊为戊木之墓，己戊为戊地户，故名墓神不明，地户逢星，宜遁迹隐形为利。',
  '己丙':'为火悖地户，男人冤冤相害，女人必致淫污。',
  '己丁':'因戌为火墓，故名为朱雀入墓，文书词讼，先曲后直。',
  '己己':'名为地户逢鬼，病者发凶或必死，百事不遂，暂不谋为，谋为则凶。',
  '己庚':'名为刑格返名，词讼先动者不利，如临阴星则有谋害之情。',
  '己辛':'名为游魂入墓，易遭阴邪鬼魅作祟。',
  '己壬':'名为地网高张，狡童佚女，奸情伤杀，凶。',
  '己癸':'名为地刑玄武，男女疾病垂危，有囚狱词讼之灾。',
  '庚戊':'庚金克甲木，谓天乙伏宫，百事不可谋，大凶。',
  '庚乙':'为太白逢星，退吉进凶，谋为不利。',
  '庚丙':'为太白入荧，测贼盗时，看贼人来不来，太白入荧，贼定要来，为客进利，为主破财。',
  '庚丁':'名为亭亭之格，因私匿或男女关系起官司是非，门吉有救，门凶事必凶。',
  '庚己':'名为官符刑格，主有官司口舌，因官讼被判刑，住宅狱更凶。',
  '庚庚':'名为太白同宫，又名战格，官灾横祸，兄弟或同辈朋友相冲撞，不利为事。',
  '庚辛':'名为白虎干格，不宜远行，远行车折马伤，求财更为大凶。',
  '庚壬':'为上格，壬水主流动，庚为阻隔之神，故远行道路迷失，男女音信难通。',
  '庚癸':'名为大格，因寅申相冲克，庚为道路，故多主车祸，行人不至，官事不止，生育母子俱伤，大凶。',
  '辛戊':'辛金克甲木，子午又相冲，故为困龙被伤，主官司破财，屈抑守分尚可，妄动则带来祸殃。',
  '辛乙':'辛金冲克乙木，故名为白虎猖狂，家败人亡，远行多灾殃；测婚离散，主因男人。',
  '辛丙':'名干合悖师，门吉则事吉，门凶则事凶，测事易因财物致讼。',
  '辛丁':'辛为狱神，丁为星奇，故名为狱神得奇，经商求财获利倍增，囚人逢天赦释免。',
  '辛己':'辛为罪人，戌为午火之库，故名为入狱自刑，奴仆背主，有苦诉讼难伸。',
  '辛庚':'名为白虎出力，刀刃相交，主客相残，逊让退步稍可，强进血溅衣衫。',
  '辛辛':'因午午为自刑，故名为伏吟天庭，公废私就，讼狱自罹罪名。',
  '辛壬':'因壬为凶蛇，辛为牢狱，故名为凶蛇入狱，两男争女，讼狱不息，先动失理。',
  '辛癸':'因辛为天牢，癸为华盖，故名为天牢华盖，日月失明，误入天网，动止乖张。',
  '壬戊':'因壬为小蛇，甲为青龙，故为小蛇化龙，男人发达，女人产婴童。',
  '壬乙':'名为小蛇得势，女人柔顺，男人通达，测孕育生子，禄马光华。',
  '壬丙':'名为水蛇入火，因壬丙相冲克，故主官灾刑禁，络绎不绝。',
  '壬丁':'因丁壬相合，故名干合蛇刑，文书牵连，贵人匆匆，男吉女凶。',
  '壬己':'因辰戌相冲，故名为反吟蛇刑，主官讼败诉，大祸将至，顺守可吉，妄动必凶。',
  '壬庚':'因庚为太白，壬为蛇，故名为太白擒蛇，刑狱公平，立剖邪正。',
  '壬辛':'因辛金入辰水之墓，故名为螣蛇相缠，纵得吉门，亦不能安宁，若有谋望，被人欺瞒。',
  '壬壬':'名为蛇入地罗，外人缠绕，内事索索，吉门吉星，庶免磋跎。',
  '壬癸':'名为幼女奸淫，主有家丑外扬之事发生，门吉星凶，易反福为祸。',
  '癸戊':'戊癸相合，名为天乙会合，吉门宜求财，婚姻喜美，吉人赞助成合。若门凶迫制，反祸官非。',
  '癸乙':'名为华盖逢星，贵人禄位，常人平安。门吉则吉，门凶则凶。',
  '癸丙':'名为华盖悖师，贵贱逢之皆不利，惟上人见喜。',
  '癸丁':'因癸水冲克丁火，丁火烧灼癸水，故名为螣蛇夭矫，文书官司，火焚也逃不掉。',
  '癸己':'名为华盖地户，男女测之，音信皆阻，此格躲灾避难方为吉。',
  '癸庚':'名为太白入网，主以暴力争讼，自罹罪责。',
  '癸辛':'名为网盖天牢，主官司败诉，死罪难逃；测病亦大凶。',
  '癸壬':'因癸、壬均为水蛇，故名复见螣蛇，主嫁娶重婚，后嫁无子，不保年华。',
  '癸癸':'名为天网四张，主行人失伴，病讼皆伤。',
};

/* 常用吉格 */
const GOOD_GE = {
  '戊丙':'青龙返首', '丙戊':'飞鸟跌穴', '丁乙':'人遁',
  '戊癸':'奇仪相合', '乙庚':'奇仪相合', '丙辛':'奇仪相合', '丁壬':'奇仪相合',
};
/* 常用凶格 */
const BAD_GE = {
  '乙辛':'青龙逃走', '辛乙':'白虎猖狂', '丁癸':'朱雀投江', '癸丁':'螣蛇夭矫',
  '丙庚':'荧入太白', '庚丙':'太白入荧', '庚癸':'大格', '庚壬':'上格（小格）',
  '庚己':'刑格', '庚戊':'伏宫格', '戊庚':'飞宫格', '癸癸':'天网四张',
  '庚乙':'奇格（合格）', '庚丁':'奇格（破格）',
};

/* 五行生克 */
const WUXING_SHENG = { '木':'火','火':'土','土':'金','金':'水','水':'木' };
const WUXING_KE   = { '木':'土','土':'水','水':'火','火':'金','金':'木' };
const GAN_WUXING  = { '甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水' };
const STAR_WUXING = { '天蓬':'水','天芮':'土','天冲':'木','天辅':'木','天禽':'土','天心':'金','天柱':'金','天任':'土','天英':'火' };
const DOOR_WUXING = { '开门':'金','休门':'水','生门':'土','伤门':'木','杜门':'木','景门':'火','死门':'土','惊门':'金' };

function wuxingRelation(a, b){
  if(a === b) return '比和';
  if(WUXING_SHENG[a] === b) return a + '生' + b;
  if(WUXING_KE[a] === b) return a + '克' + b;
  if(WUXING_SHENG[b] === a) return b + '生' + a;
  if(WUXING_KE[b] === a) return b + '克' + a;
  return '无';
}

/* 主排盘函数 */
function paipan(y, m, d, h, mi){
  let dy=y, dm=m, dd=d;
  if(h >= 23){
    const dt = new Date(Date.UTC(y, m-1, d) + 86400000);
    dy = dt.getUTCFullYear(); dm = dt.getUTCMonth()+1; dd = dt.getUTCDate();
  }
  const jd = toJD(y, m, d, h, mi);
  const term = currentTerm(jd, y);
  const dayIdx = dayGanzhi(dy, dm, dd);
  const yuan = Math.floor(dayIdx/5) % 3;
  const ju = term.ju[yuan];
  const palace = layoutEarth(ju, term.yin);
  const hour = hourGanzhi(dayIdx % 10, hourBranch(h));
  const xunPos = hour.idx % 10;
  const xunYi = XUNYI[Math.floor(hour.idx/10)];
  let xunLou = 0; for(let i=1;i<=9;i++) if(palace[i] === xunYi) xunLou = i;
  const xunP = LOU2P[xunLou];
  const shiGan = (hour.gan === 0) ? xunYi : GAN[hour.gan];
  let shiLou = 0; for(let i=1;i<=9;i++) if(palace[i] === shiGan) shiLou = i;
  const shiP = LOU2P[shiLou];
  const shiShiLou = term.yin ? ((xunLou - 1 - xunPos) % 9 + 9) % 9 + 1
                             : ((xunLou - 1 + xunPos) % 9) + 1;
  const shiShiP = LOU2P[shiShiLou];

  /* 天盘：值符星随时干落宫，其余星按原序旋转 */
  const heavenShift = (shiP - xunP + 8) % 8;
  const humanShift  = (shiShiP - xunP + 8) % 8;
  const spiritShift = shiP;

  /* 构建九宫完整盘面（洛书 1-9） */
  const spirits = term.yin ? SPIRITS_YIN : SPIRITS_YANG;
  const result = {
    meta: {
      datetime: `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')} ${String(h).padStart(2,'0')}:${String(mi).padStart(2,'0')}`,
      term: term.n,
      yin: term.yin,
      dun: term.yin ? '阴遁' : '阳遁',
      yuan: ['上元','中元','下元'][yuan],
      ju: ju,
      juFull: `${term.yin?'阴':'阳'}遁${ju}局`,
      dayGanzhi: GAN[dayIdx%10] + ZHI[dayIdx%12],
      hourGanzhi: GAN[hour.gan] + ZHI[hour.zhi],
      xunYi: xunYi,
      xunJia: '甲' + ZHI[Math.floor(hour.idx/10)*10 % 12] + xunYi,
      zhifu: STARS[xunP],
      zhishi: DOORS[xunP],
      shiGan: shiGan,
      shiGanPalace: PALACE_NAMES[shiP],
    },
    palaces: []
  };

  /* 逐宫填充 */
  for(let lou = 1; lou <= 9; lou++){
    const p = LOU2P[lou];
    if(lou === 5){
      result.palaces.push({
        lou: 5, name: '中五', gua: '中', wuxing: '土',
        note: '寄坤二宫',
        earth: palace[5],
        heaven: STARS[(p - heavenShift + 8) % 8],
        human: DOORS[(p - humanShift + 8) % 8],
        spirit: null,
      });
      continue;
    }
    /* 天盘干：天盘星带来的原始宫地盘干 */
    const heavenStarIdx = (p - heavenShift + 8) % 8;
    /* 天盘星原始所在宫（地盘索引）的洛书位 */
    const starOrigP = heavenStarIdx;
    /* 找原始宫地盘干 */
    let heavenGan = '';
    for(let l=1; l<=9; l++){
      if(LOU2P[l] === starOrigP && l !== 5){ heavenGan = palace[l]; break; }
    }
    /* 中五寄坤：天禽星带中五宫干 */
    if(STARS[heavenStarIdx] === '天芮'){
      /* 天芮原在坤二，天禽寄坤二，取中五干 */
      heavenGan = palace[2] + '(+' + palace[5] + '禽)';
    }

    const earthGan = palace[lou];
    const tianGan = heavenGan.replace(/\(.*\)/, '');
    const geKey = tianGan + earthGan;

    result.palaces.push({
      lou: lou,
      name: PALACE_NAMES[p],
      gua: PALACE_GUA[p],
      wuxing: PALACE_WUXING[p],
      earth: earthGan,
      heaven: STARS[heavenStarIdx],
      heavenGan: heavenGan,
      human: DOORS[(p - humanShift + 8) % 8],
      spirit: spirits[(p - spiritShift + 8) % 8],
      ge: GOOD_GE[geKey] ? { type:'吉格', name: GOOD_GE[geKey] } :
          BAD_GE[geKey]  ? { type:'凶格', name: BAD_GE[geKey] } : null,
      keying: GAN_KEY[geKey] || null,
      starWuxing: STAR_WUXING[STARS[heavenStarIdx]],
      doorWuxing: DOOR_WUXING[DOORS[(p - humanShift + 8) % 8]],
      palaceWuxing: PALACE_WUXING[p],
    });
  }

  /* 旬空 */
  const xunStart = Math.floor(hour.idx / 10) * 10;
  const kongZhi = [];
  for(let i = xunStart + 10; i < xunStart + 12; i++){
    kongZhi.push(ZHI[i % 12]);
  }
  result.meta.xunkong = kongZhi.join('') + '空';

  /* 伏吟/反吟检测 */
  result.meta.fuyin = (heavenShift === 0 && humanShift === 0);
  result.meta.fanyin = (heavenShift === 4 || humanShift === 4);

  return result;
}

/* ---------- CLI 入口 ---------- */
function main(){
  let y, m, d, h, mi;
  const arg = process.argv[2];
  if(arg){
    const match = arg.match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{1,2})/);
    if(match){
      [, y, m, d, h, mi] = match.map(Number);
    } else {
      console.error('格式错误，请使用: node paipan.js "YYYY-MM-DD HH:mm"');
      process.exit(1);
    }
  } else {
    const now = new Date(Date.now() + 8*3600000);
    y = now.getUTCFullYear(); m = now.getUTCMonth()+1; d = now.getUTCDate();
    h = now.getUTCHours(); mi = now.getUTCMinutes();
  }
  const result = paipan(y, m, d, h, mi);
  console.log(JSON.stringify(result, null, 2));
}

main();
