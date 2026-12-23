// 略図プリセット316種（既存160種はPC版 mamezu_presets.js の UNIQUE_PRESETS_160 と
// buildPresetObjectsUnique の shape 生成ロジックを DrawEl へ移植）。
// 座標は PC版の作図空間（おおむね x:40-840 / y:42-515）を origin だけ平行移動して返す。
import { uid, type DrawEl, type FlowNode } from "./types";
import { approxTextWidth } from "./geometry";

export interface PresetDef {
  key: string;
  cat: string;
  catLabel: string;
  name: string;
  desc: string;
  note: string;
}

export const PRESET_CATEGORIES: { id: string; label: string }[] = [
  { id: "demo", label: "解体・撤去手順" },
  { id: "crane_work", label: "クレーン・玉掛け" },
  { id: "scaffold_work", label: "足場・仮設" },
  { id: "elec_work", label: "電気・配線・LOTO" },
  { id: "pipe_work", label: "配管・バルブ" },
  { id: "ky", label: "KY・安全確認" },
  { id: "process", label: "工程・段取り" },
  { id: "carry", label: "搬入・搬出・台車" },
  { id: "check", label: "点検・チェック" },
  { id: "emerg", label: "緊急時対応" },
  { id: "org", label: "組織・体制" },
  { id: "mat", label: "資材・数量" },
  { id: "weather", label: "天気・季節対応" },
  { id: "foundation", label: "基礎・地盤・杭" },
  { id: "rc", label: "RC躯体・配筋" },
  { id: "steel", label: "鉄骨・溶接・金物" },
  { id: "exterior", label: "防水・屋根・外壁" },
  { id: "interior", label: "内装・開口・階段" },
  { id: "hvac_plumb", label: "給排水・衛生・空調" },
  { id: "elec", label: "電気・通信・計装" },
  { id: "civil_safety", label: "仮設・安全・土木測量" },
];

interface PresetRaw {
  key: string;
  cat: string;
  name: string;
  desc: string;
  shape: string;
  note: string;
  steps?: string[];
  items?: string[];
}

const PRESET_RAW: PresetRaw[] = [
  { key: "blank", cat: "foundation", name: "⬜ 000. 白紙クリア（リセット）", desc: "キャンバスを真っ白にリセットします", shape: "blank", note: "" },
  { key: "f_01", cat: "foundation", name: "001. 独立フーチング基礎断面", desc: "捨てコン・砕石・基礎幅確認", shape: "footing", note: "捨てコン t=50 / 砕石 t=150" },
  { key: "f_02", cat: "foundation", name: "002. 布基礎立ち上がり断面", desc: "立ち上がり幅・かぶり確認", shape: "strip_footing", note: "立上り幅 150mm 確認" },
  { key: "f_03", cat: "foundation", name: "003. べた基礎耐圧盤配筋", desc: "上下主筋ピッチ・ハンチ確認", shape: "mat", note: "上下主筋 D13@200" },
  { key: "f_04", cat: "foundation", name: "004. 既製杭 杭頭補強詳細", desc: "杭頭定着長・中詰め確認", shape: "pile", note: "杭頭定着長 40d以上" },
  { key: "f_05", cat: "foundation", name: "005. 地中梁貫通スリーブ補強", desc: "ダイヤ斜め筋・離隔確認", shape: "sleeve", note: "ダイヤ斜め筋 4-D13" },
  { key: "f_06", cat: "foundation", name: "006. L型擁壁断面・水抜き穴", desc: "底版幅・水抜きパイプ勾配", shape: "retaining", note: "水抜き穴 VP50 @2.0m" },
  { key: "f_07", cat: "foundation", name: "007. 根切り掘削法面・釜場排水", desc: "掘削勾配・砕石敷均し厚", shape: "excavation", note: "法面勾配・砕石転圧確認" },
  { key: "f_08", cat: "foundation", name: "008. 基礎通り芯・アンカー配置平面", desc: "X-Y通り芯交点とアンカー芯ズレ", shape: "plan", note: "アンカー芯ズレ ±2mm以内" },
  { key: "f_09", cat: "foundation", name: "009. 基礎断熱・防湿フィルム納まり", desc: "防湿シート重ね代150mm", shape: "section", note: "防湿シート重ね代 150mm以上" },
  { key: "f_10", cat: "foundation", name: "010. ピット内人通口・補強筋詳細", desc: "人通口開口幅600×H800", shape: "opening", note: "人通口周囲補強筋確認" },
  { key: "f_11", cat: "foundation", name: "011. 場所打ちコンクリート杭 鉄筋籠", desc: "主筋・帯筋・スペーサー配置", shape: "pile", note: "鉄筋籠かぶり 75mm以上" },
  { key: "f_12", cat: "foundation", name: "012. 柱状地盤改良（ソイルセメント）", desc: "改良径・杭心位置・天端処理", shape: "pile", note: "改良天端レベル確認" },
  { key: "f_13", cat: "foundation", name: "013. 表層地盤改良・転圧厚さ断面", desc: "改良厚・締固め密度確認", shape: "excavation", note: "表層改良厚 t=500 確認" },
  { key: "f_14", cat: "foundation", name: "014. 親杭横矢板 土留め壁断面", desc: "H形鋼親杭・木矢板・切梁", shape: "retaining", note: "横矢板隙間裏込め確認" },
  { key: "f_15", cat: "foundation", name: "015. 鋼矢板（シートパイル）打設平面", desc: "継手噛み合わせ・腹起し", shape: "plan", note: "鋼矢板継手噛み合わせ確認" },
  { key: "f_16", cat: "foundation", name: "016. エレベーターピット防水・配筋", desc: "ピット底版下がり・止水板", shape: "mat", note: "ピット底版かぶり 60mm以上" },
  { key: "f_17", cat: "foundation", name: "017. 二重スラブ・湧水ピット排水溝", desc: "ピット内水勾配・ポンプ桝", shape: "slope_pipe", note: "ピット排水勾配 1/100" },
  { key: "f_18", cat: "foundation", name: "018. 基礎梁ハンチ部・主筋定着詳細", desc: "ハンチ勾配1:3・スターラップ", shape: "beam_joint", note: "ハンチ部あばら筋密配筋" },
  { key: "f_19", cat: "foundation", name: "019. 境界際・偏心フーチング基礎", desc: "敷地境界離隔・地中梁ねじれ補強", shape: "strip_footing", note: "隣地境界離隔・偏心補強" },
  { key: "f_20", cat: "foundation", name: "020. 深基礎（段差基礎）立ち上がり納まり", desc: "安息角30°以内・段差補強筋", shape: "stair", note: "深基礎安息角 30°以内確認" },
  { key: "rc_01", cat: "rc", name: "021. RC柱断面（主筋・帯筋・かぶり）", desc: "帯筋フック135°・かぶり40mm", shape: "rebar", note: "かぶり厚 40mm以上確保" },
  { key: "rc_02", cat: "rc", name: "022. RC大梁・小梁仕口部配筋", desc: "端部フープ密配筋間隔確認", shape: "beam_joint", note: "仕口部帯筋 @100 確認" },
  { key: "rc_03", cat: "rc", name: "023. スラブ配筋（上下端筋・馬）", desc: "馬スペーサー配置間隔確認", shape: "mat", note: "馬スペーサー @900配置" },
  { key: "rc_04", cat: "rc", name: "024. スラブ開口45°斜め補強筋", desc: "四隅斜め補強筋・定着長", shape: "opening", note: "開口補強筋 2-D13" },
  { key: "rc_05", cat: "rc", name: "025. 打ち継ぎ目・止水板処理詳細", desc: "レイタンス除去・止水板中央設置", shape: "section", note: "打継面清掃・止水板確認" },
  { key: "rc_06", cat: "rc", name: "026. RC耐力壁・開口周囲補強筋", desc: "縦横配筋ピッチ・開口補強", shape: "wall_rebar", note: "壁縦横筋 D10@200ダブル" },
  { key: "rc_07", cat: "rc", name: "027. 鉄筋ガス圧接・機械式継手", desc: "膨らみ径1.4d以上・偏心確認", shape: "rebar_lap", note: "圧接膨らみ径 1.4d以上" },
  { key: "rc_08", cat: "rc", name: "028. 片持ちスラブ・バルコニー配筋", desc: "上端主筋位置・かぶり厚厳守", shape: "cantilever", note: "上端筋下がり防止スペーサー" },
  { key: "rc_09", cat: "rc", name: "029. 型枠セパレーター・Pコン配置", desc: "フォームタイ締付・桟木間隔", shape: "formwork", note: "セパ間隔 @600以内" },
  { key: "rc_10", cat: "rc", name: "030. 柱頭・梁主筋定着折り曲げ詳細", desc: "投影定着長・余長確認", shape: "footing", note: "梁主筋定着長 35d以上" },
  { key: "rc_11", cat: "rc", name: "031. 柱主筋段落とし・絞り詳細", desc: "絞り勾配1/6以下・帯筋補強", shape: "pile", note: "主筋絞り勾配 1/6以下" },
  { key: "rc_12", cat: "rc", name: "032. 梁貫通スリーブ・市販補強金物", desc: "梁せい1/3以下・端部離隔距離", shape: "sleeve", note: "梁端部より 1.5D以上離隔" },
  { key: "rc_13", cat: "rc", name: "033. ボイドスラブ配筋・浮き上がり防止", desc: "ボイド管固定バンド・上下筋", shape: "mat", note: "ボイド管浮上り防止結束" },
  { key: "rc_14", cat: "rc", name: "034. RC階段スラブ配筋・ササラ納まり", desc: "折れ点主筋交差・段型枠高さ", shape: "stair", note: "階段折れ点主筋交差定着" },
  { key: "rc_15", cat: "rc", name: "035. スラブ型枠支保工（パイプサポート）", desc: "水平つなぎ2方向・ジャッキベース", shape: "scaffold", note: "支保工水平つなぎ 2方向設置" },
  { key: "rc_16", cat: "rc", name: "036. コンクリート打設順序・打重ね時間", desc: "コールドジョイント防止・バイブ挿入", shape: "plan", note: "打重ね時間外気温25℃以下150分" },
  { key: "rc_17", cat: "rc", name: "037. 打放しコンクリート目地棒・Pコン", desc: "面木・目地棒割付・剥離剤塗布", shape: "wall_rebar", note: "Pコン割付・面木精度確認" },
  { key: "rc_18", cat: "rc", name: "038. 誘発目地・ひび割れ制御断面", desc: "断面欠損率20%以上・シーリング", shape: "sealing", note: "誘発目地深さ・シーリング充填" },
  { key: "rc_19", cat: "rc", name: "039. 増打ちコンクリート・あと施工アンカー", desc: "目荒らし・差筋アンカー引張試験", shape: "bolt_plate", note: "目荒らし・差筋定着深さ確認" },
  { key: "rc_20", cat: "rc", name: "040. 屋上スラブ水勾配・天端押さえ", desc: "金ゴテ押さえ・天端レベラー確認", shape: "slope_pipe", note: "スラブ天端レベル ±3mm以内" },
  { key: "st_01", cat: "steel", name: "041. 鉄骨柱脚ベースプレート詳細", desc: "無収縮モルタル・アンカー2重ナット", shape: "footing", note: "ベース下グラウト充填" },
  { key: "st_02", cat: "steel", name: "042. 鉄骨大梁高力ボルト摩擦接合", desc: "一次締め・マーキング・軸力確認", shape: "bolt_plate", note: "ボルト本数・マーキング確認" },
  { key: "st_03", cat: "steel", name: "043. 鉄骨梁貫通孔補強リング詳細", desc: "補強リング全周隅肉溶接脚長", shape: "sleeve", note: "補強リング全周溶接" },
  { key: "st_04", cat: "steel", name: "044. デッキプレート・頭付きスタッド", desc: "打抜き溶接高さ・曲げ試験", shape: "deck_stud", note: "スタッド溶接高さ確認" },
  { key: "st_05", cat: "steel", name: "045. 鉄骨階段ささら桁・段板詳細", desc: "蹴上・踏面寸法・溶接確認", shape: "stair", note: "蹴上・踏面寸法確認" },
  { key: "st_06", cat: "steel", name: "046. 柱・梁仕口ダイアフラム溶接", desc: "裏当て金・エンドタブ処理", shape: "beam_joint", note: "UT探傷検査・エンドタブ処理" },
  { key: "st_07", cat: "steel", name: "047. ターンバックルブレース接合部", desc: "ガセットプレート・ゆるみ止め", shape: "brace", note: "ブレース張り具合・ナット確認" },
  { key: "st_08", cat: "steel", name: "048. 外壁ALC・カーテンウォール取付金物", desc: "スライド金物・溶接防錆塗装", shape: "section", note: "溶接部ジンクリッチ防錆塗装" },
  { key: "st_09", cat: "steel", name: "049. 耐火被覆（ロックウール吹付）厚", desc: "柱・梁吹付厚さピン確認", shape: "rebar", note: "耐火被覆厚 25mm以上" },
  { key: "st_10", cat: "steel", name: "050. 鉄骨建て方ワイヤー・建入れ直し", desc: "下げ振り・トランシット垂直確認", shape: "scaffold", note: "柱垂直度 1/1000以内" },
  { key: "st_11", cat: "steel", name: "051. アンカーボルト位置固定テンプレート", desc: "型枠固定フレーム・ネジ山養生", shape: "plan", note: "アンカー出寸法・垂直度確認" },
  { key: "st_12", cat: "steel", name: "052. 露出柱脚・根巻きコンクリート補強", desc: "根巻き高さ・フープ筋配置", shape: "pile", note: "根巻きコンクリート高さ確認" },
  { key: "st_13", cat: "steel", name: "053. H形鋼小梁・ガセットプレート溶接", desc: "スカラップ処理・溶接脚長サイズ", shape: "bolt_plate", note: "隅肉溶接脚長 6mm以上" },
  { key: "st_14", cat: "steel", name: "054. エレクションピース・仮ボルト締結", desc: "建て方時仮ボルト全数締付", shape: "opening", note: "仮ボルト全数締付・落下防止" },
  { key: "st_15", cat: "steel", name: "055. 母屋・胴縁（C形チャンネル鋼）取付", desc: "ピース溶接・ボルト締付間隔", shape: "wall_rebar", note: "胴縁ピッチ・レベル確認" },
  { key: "st_16", cat: "steel", name: "056. 片持ち鉄骨庇・ブラケット接合", desc: "フランジ連続溶接・水勾配確認", shape: "cantilever", note: "庇ブラケット溶接UT確認" },
  { key: "st_17", cat: "steel", name: "057. 鉄骨建方用親綱支柱・安全ネット", desc: "梁上親綱緊張・水平ネット張り", shape: "handrail", note: "親綱支柱取付・安全帯2丁掛け" },
  { key: "st_18", cat: "steel", name: "058. デッキプレート端部・止め金具納まり", desc: "梁上掛かり代50mm以上・焼抜き栓溶接", shape: "deck_stud", note: "デッキ掛かり代 50mm以上" },
  { key: "st_19", cat: "steel", name: "059. 鉄骨塗装（さび止め・上塗り膜厚）", desc: "ケレン清掃・ボルト接合面無塗装", shape: "sealing", note: "摩擦接合面無塗装養生確認" },
  { key: "st_20", cat: "steel", name: "060. クレーン揚重ピース・玉掛け角度", desc: "吊り角度60°以内・シャックル確認", shape: "crane_plan", note: "玉掛け吊り角度 60°以内" },
  { key: "ex_01", cat: "exterior", name: "061. 屋上防水立上り・アルミ笠木納まり", desc: "立上り高さ300mm以上・端末押え", shape: "parapet", note: "立上り高さ 300mm以上" },
  { key: "ex_02", cat: "exterior", name: "062. 屋上ルーフドレン・改修ドレン詳細", desc: "増張り補強・ストレーナー設置", shape: "sleeve", note: "ドレン周囲増張り補強" },
  { key: "ex_03", cat: "exterior", name: "063. サッシ周囲先張り防水テープ詳細", desc: "下枠→縦枠→上枠の重ね順", shape: "opening", note: "防水テープ重ね代 50mm以上" },
  { key: "ex_04", cat: "exterior", name: "064. 外壁縦目地・2面接着シーリング", desc: "ボンドブレーカー・充填深さ", shape: "sealing", note: "2面接着ボンドブレーカー" },
  { key: "ex_05", cat: "exterior", name: "065. バルコニー側溝・水勾配断面", desc: "水勾配1/100・巾木防水立上り", shape: "stair", note: "側溝勾配 1/100 確認" },
  { key: "ex_06", cat: "exterior", name: "066. 折板屋根・タイトフレーム緊結", desc: "剣先ボルト締付・ケラバ包み", shape: "deck_stud", note: "タイトフレーム溶接・緊結" },
  { key: "ex_07", cat: "exterior", name: "067. 外壁通気胴縁・防虫網・水切り", desc: "土台水切り離隔・通気層確保", shape: "section", note: "通気層 18mm以上確保" },
  { key: "ex_08", cat: "exterior", name: "068. 屋上設備架台・防水巻上げ処理", desc: "架台基礎防水立上り・保護マット", shape: "footing", note: "架台基礎周囲防水巻上げ" },
  { key: "ex_09", cat: "exterior", name: "069. エキスパンションジョイント（EXP.J）", desc: "可動クリアランス・止水シート", shape: "exp_joint", note: "可動クリアランス確保" },
  { key: "ex_10", cat: "exterior", name: "070. 外壁タイル張り・伸縮調整目地", desc: "下地モルタル厚・打診確認", shape: "wall_rebar", note: "伸縮調整目地 @3〜4m" },
  { key: "ex_11", cat: "exterior", name: "071. 塩ビシート防水・絶縁工法ディスク", desc: "固定ディスク間隔・熱融着幅", shape: "plan", note: "シート熱融着幅 40mm以上" },
  { key: "ex_12", cat: "exterior", name: "072. ウレタン塗膜防水・通気緩衝シート", desc: "脱気筒設置位置・塗布膜厚確認", shape: "mat", note: "脱気筒設置・塗膜厚確認" },
  { key: "ex_13", cat: "exterior", name: "073. 屋上保護コンクリート・伸縮目地", desc: "目地割付@3.0m・クッション材", shape: "grid_plan", note: "保護コン伸縮目地 @3.0m" },
  { key: "ex_14", cat: "exterior", name: "074. 外壁貫通パイプ周り・止水シール処理", desc: "スリーブ周囲プライマー・シール充填", shape: "sleeve", note: "貫通管周り止水シール充填" },
  { key: "ex_15", cat: "exterior", name: "075. 軒天換気口・防火ダンパー納まり", desc: "軒天ボード目地・換気有効面積", shape: "ceiling", note: "軒天換気口防火仕様確認" },
  { key: "ex_16", cat: "exterior", name: "076. 金属縦葺き屋根（立平葺き）棟納まり", desc: "棟包み・エプロン面戸・捨水切り", shape: "cantilever", note: "棟部捨水切り・面戸設置" },
  { key: "ex_17", cat: "exterior", name: "077. 窯業系サイディング・出隅・中間水切り", desc: "通気金具留め・釘頭タッチアップ", shape: "section", note: "通気層連続・釘頭補修確認" },
  { key: "ex_18", cat: "exterior", name: "078. ALCパネル外壁・ロッキング工法目地", desc: "パネル間目地幅・バックアップ材", shape: "sealing", note: "ALC目地シール厚 10mm以上" },
  { key: "ex_19", cat: "exterior", name: "079. 外部階段・踊り場ノンスリップ金物", desc: "段鼻金物固定・水切り勾配", shape: "stair", note: "段鼻ノンスリップ・水勾配" },
  { key: "ex_20", cat: "exterior", name: "080. 屋上ハト小屋（配管立上り囲い）防水", desc: "フード取付・防水立上り250mm", shape: "parapet", note: "ハト小屋防水立上り 250mm" },
  { key: "in_01", cat: "interior", name: "081. LGS軽量鉄骨間仕切壁断面", desc: "スタッド@303・PB12.5×2枚千鳥", shape: "section", note: "PB12.5×2枚 千鳥張り" },
  { key: "in_02", cat: "interior", name: "082. 天井吊りボルト・耐震ブレース", desc: "吊りボルト@900・壁際クリアランス", shape: "ceiling", note: "耐震ブレース・壁際隙間" },
  { key: "in_03", cat: "interior", name: "083. 階段蹴上・踏面・手すり高さ寸法", desc: "蹴上・踏面・手すり800mm確認", shape: "stair", note: "蹴上180 / 踏面260 / 手すりH800" },
  { key: "in_04", cat: "interior", name: "084. 防火戸枠・鋼製建具モルタル充填", desc: "枠周囲密実充填・建付け確認", shape: "opening", note: "枠周囲モルタル密実充填" },
  { key: "in_05", cat: "interior", name: "085. OAフロア・二重床支持脚納まり", desc: "レベル調整・壁際際根太補強", shape: "mat", note: "床レベル・際根太補強確認" },
  { key: "in_06", cat: "interior", name: "086. 界壁（遮音壁）スラブ下到達詳細", desc: "天井裏スラブ下までボード貼上げ", shape: "parapet", note: "界壁スラブ下まで隙間なく施工" },
  { key: "in_07", cat: "interior", name: "087. 天井点検口・補強下地枠平面", desc: "450角・600角点検口位置確認", shape: "plan", note: "点検口周囲野縁補強" },
  { key: "in_08", cat: "interior", name: "088. 屋内スロープ勾配・点字ブロック", desc: "勾配1/12以下・手すり2段", shape: "cantilever", note: "スロープ勾配 1/12 以下" },
  { key: "in_09", cat: "interior", name: "089. ユニットバス・水廻り床段差納まり", desc: "バリアフリー段差・給排水立上げ", shape: "piping", note: "入口枠段差 0〜3mm以内" },
  { key: "in_10", cat: "interior", name: "090. 断熱材（グラスウール）隙間充填", desc: "防湿層連続・コンセント周り処理", shape: "formwork", note: "断熱材隙間・防湿テープ確認" },
  { key: "in_11", cat: "interior", name: "091. 乾式二重床（パーティクルボード）端部", desc: "壁際緩衝材・支持脚接着固定", shape: "mat", note: "壁際防振ゴム・レベル確認" },
  { key: "in_12", cat: "interior", name: "092. システム天井（グリッド天井）割付", desc: "照明・吹出口・感知器モジュール配置", shape: "plan", note: "システム天井グリッド割付確認" },
  { key: "in_13", cat: "interior", name: "093. 窓台・カーテンボックス下地補強", desc: "合板下地12mm・額縁チリ寸法", shape: "ceiling", note: "カーテンボックス下地合板補強" },
  { key: "in_14", cat: "interior", name: "094. トイレブース・ライニング壁断面", desc: "配管スペース幅・ライニング天端", shape: "strip_footing", note: "ライニング天端高さ・配管空間" },
  { key: "in_15", cat: "interior", name: "095. 自動ドアエンジンボックス・センサー", desc: "無目枠補強・有効開口幅確保", shape: "opening", note: "無目枠補強・有効開口幅確認" },
  { key: "in_16", cat: "interior", name: "096. 防煙垂れ壁（不燃ガラス）取付詳細", desc: "天井下500mm以上・振れ止め金具", shape: "ceiling", note: "防煙垂れ壁下端 FL+2000以上" },
  { key: "in_17", cat: "interior", name: "097. 幅木（ソフト幅木・木幅木）出隅入隅", desc: "床仕上げ材との取り合い・接着確認", shape: "section", note: "幅木入隅突き付け・接着確認" },
  { key: "in_18", cat: "interior", name: "098. フローリング直張り・遮音等級L45", desc: "専用ウレタンボンド・壁際隙間", shape: "mat", note: "遮音フローリング壁際隙間確保" },
  { key: "in_19", cat: "interior", name: "099. シャッターボックス・点検口納まり", desc: "スラット軌跡・ガイドレール埋め込み", shape: "shutter", note: "シャッター点検口位置確認" },
  { key: "in_20", cat: "interior", name: "100. 建具戸当たり・ドアクローザー補強", desc: "枠内補強プレート・開閉軌跡干渉", shape: "door_plan", note: "ドア開閉軌跡・干渉確認" },
  { key: "hp_01", cat: "hvac_plumb", name: "101. 給水・排水管平面系統図", desc: "給水・排水離隔・バルブ位置", shape: "piping", note: "給水・排水離隔確認" },
  { key: "hp_02", cat: "hvac_plumb", name: "102. 排水横引き管・勾配1/100断面", desc: "管径別勾配・吊りバンド間隔", shape: "slope_pipe", note: "排水勾配 1/100 確保" },
  { key: "hp_03", cat: "hvac_plumb", name: "103. 防火区画貫通ダンパー（FD）詳細", desc: "点検口位置・ロックウール充填", shape: "sleeve", note: "FD点検口・耐火充填確認" },
  { key: "hp_04", cat: "hvac_plumb", name: "104. 天井懐ダクト・梁下クリアランス", desc: "角ダクト・冷媒管・天井高干渉", shape: "ceiling", note: "梁下クリアランス確保" },
  { key: "hp_05", cat: "hvac_plumb", name: "105. 受水槽・空調室外機防振架台", desc: "防振ゴム・アンカーボルト緊結", shape: "footing", note: "アンカーボルト緊結確認" },
  { key: "hp_06", cat: "hvac_plumb", name: "106. 屋外排水桝・インバート勾配詳細", desc: "流入管と流出管の段差・蓋高さ", shape: "manhole", note: "インバート平滑・蓋GL合せ" },
  { key: "hp_07", cat: "hvac_plumb", name: "107. 給水ポンプ周り・逆止弁・圧力計", desc: "仕切弁・ストレーナー・フレキ継手", shape: "valve_line", note: "バルブ開閉方向・フレキ確認" },
  { key: "hp_08", cat: "hvac_plumb", name: "108. 冷媒管・ドレン管保温巻き詳細", desc: "保温材継ぎ目テープ・勾配確認", shape: "rebar_lap", note: "保温材隙間なし・ドレン勾配" },
  { key: "hp_09", cat: "hvac_plumb", name: "109. スプリンクラーヘッド配置離隔", desc: "壁・梁・照明器具からの離隔距離", shape: "plan", note: "壁面離隔 100mm以上" },
  { key: "hp_10", cat: "hvac_plumb", name: "110. 給排水水圧試験・満水試験要領", desc: "試験圧力・保持時間・ゲージ確認", shape: "opening", note: "水圧試験 1.75MPa / 60分" },
  { key: "hp_11", cat: "hvac_plumb", name: "111. 排水通気管（ループ通気・伸頂通気）", desc: "封水切れ防止・合流高さ位置", shape: "piping", note: "通気管合流高さ FL+150以上" },
  { key: "hp_12", cat: "hvac_plumb", name: "112. グリーストラップ（阻集器）納まり", desc: "バスケット・トラップ深さ・蓋レベル", shape: "manhole", note: "グリーストラップ蓋レベル確認" },
  { key: "hp_13", cat: "hvac_plumb", name: "113. 屋内消火栓ボックス・配管接続詳細", desc: "放水口高さ・表示灯電源・周囲離隔", shape: "opening", note: "消火栓前障害物なし確認" },
  { key: "hp_14", cat: "hvac_plumb", name: "114. 全熱交換器（ロスナイ）ダクト接続", desc: "外気取入OAと排気EAの離隔距離", shape: "plan", note: "OA・EAガラリ離隔 2.0m以上" },
  { key: "hp_15", cat: "hvac_plumb", name: "115. エアコンドレンアップ・トラップ詳細", desc: "封水深さ50mm以上・掃除口設置", shape: "slope_pipe", note: "ドレントラップ封水深さ確認" },
  { key: "hp_16", cat: "hvac_plumb", name: "116. パイプシャフト（PS）内配管割付平面", desc: "給水・排水・ガス・消火管メンテ空間", shape: "plan", note: "PS内バルブ操作空間確保" },
  { key: "hp_17", cat: "hvac_plumb", name: "117. 埋設給水管・凍結深度・サヤ管ヘッダー", desc: "凍結深度以下埋設・サヤ管曲げ半径", shape: "excavation", note: "凍結深度・埋設シート確認" },
  { key: "hp_18", cat: "hvac_plumb", name: "118. 衛生器具（大便器・洗面器）給排水芯", desc: "壁心・床面からの給排水芯寸法", shape: "strip_footing", note: "便器排水芯 200mm確認" },
  { key: "hp_19", cat: "hvac_plumb", name: "119. 角ダクト吊り金物・耐震振れ止め", desc: "アングル受け・全ネジ吊りピッチ", shape: "ceiling", note: "ダクト吊り間隔 @2.0m以内" },
  { key: "hp_20", cat: "hvac_plumb", name: "120. 気密試験（冷媒配管窒素加圧試験）", desc: "試験圧力4.15MPa・24時間保持", shape: "valve_line", note: "窒素加圧 4.15MPa 圧力保持" },
  { key: "el_01", cat: "elec", name: "121. 強電・弱電ケーブルラック離隔断面", desc: "強電と弱電の離隔150mm以上", shape: "ceiling", note: "強電・弱電離隔 150mm以上" },
  { key: "el_02", cat: "elec", name: "122. 分電盤・制御盤据付・操作スペース", desc: "盤前保守スペース600mm以上", shape: "footing", note: "盤面操作スペース 600mm以上" },
  { key: "el_03", cat: "elec", name: "123. 地中埋設電線管（FEP）断面詳細", desc: "埋設深さ・保護砂・埋設表示シート", shape: "excavation", note: "埋設シート・砕石基礎確認" },
  { key: "el_04", cat: "elec", name: "124. 自火報感知器・空調吹出口離隔", desc: "吹出口から1.5m以上離隔", shape: "plan", note: "空調吹出口より 1.5m以上離隔" },
  { key: "el_05", cat: "elec", name: "125. コンセント・スイッチボックス取付", desc: "仕上FLからの高さ・隣室背中合せ注意", shape: "opening", note: "取付高さ FL+300 / 通り確認" },
  { key: "el_06", cat: "elec", name: "126. 接地極（アース棒）埋設・抵抗測定", desc: "D種接地100Ω以下・接続端子", shape: "pile", note: "D種接地抵抗 100Ω以下確認" },
  { key: "el_07", cat: "elec", name: "127. スラブ配管（CD・PF管）曲げ半径", desc: "管外径の6倍以上の曲げ半径", shape: "mat", note: "曲げ半径 6D以上・結束固定" },
  { key: "el_08", cat: "elec", name: "128. 屋上避雷針・導線支持間隔詳細", desc: "保護角確認・導線支持@1.0m", shape: "parapet", note: "避雷導線支持間隔 1.0m以内" },
  { key: "el_09", cat: "elec", name: "129. 防火区画貫通ケーブル・耐火パテ", desc: "貫通部両側パテ充填・不燃処理", shape: "sleeve", note: "区画貫通部 耐火パテ充填" },
  { key: "el_10", cat: "elec", name: "130. 仮設分電盤・漏電遮断器点検図", desc: "アース接続・感度電流15mA以下", shape: "scaffold", note: "ELB動作テスト・アース確認" },
  { key: "el_11", cat: "elec", name: "131. キュービクル高圧受電設備・離隔距離", desc: "操作面1.5m以上・点検面0.6m以上", shape: "plan", note: "キュービクル周囲離隔距離確認" },
  { key: "el_12", cat: "elec", name: "132. 非常照明・誘導灯取付高さと視認範囲", desc: "床面照度1lx以上・遮蔽物なし", shape: "opening", note: "誘導灯視認性・非常電源確認" },
  { key: "el_13", cat: "elec", name: "133. 金属電線管（ねじなし・厚鋼）支持間隔", desc: "サドル固定間隔2.0m以内・ボックス際", shape: "piping", note: "電線管サドル支持 @2.0m以内" },
  { key: "el_14", cat: "elec", name: "134. 太陽光発電パネル架台・DCケーブル処理", desc: "架台風圧荷重・ケーブル保護管", shape: "cantilever", note: "DCケーブル紫外線保護・接地" },
  { key: "el_15", cat: "elec", name: "135. 情報コンセント（LAN・光）・MDF盤構成", desc: "Cat6A曲げ半径・成端ラベル表示", shape: "rebar_lap", note: "LANケーブル曲げ半径・試験" },
  { key: "el_16", cat: "elec", name: "136. 防犯カメラ・外部センサーポール建柱", desc: "基礎根入れ深さ・防水プルボックス", shape: "pile", note: "ポール基礎深さ・防水ボックス" },
  { key: "el_17", cat: "elec", name: "137. EV充電器スタンド・専用回路配線", desc: "漏電遮断器・車止め離隔距離", shape: "footing", note: "EV専用回路・車止め離隔確認" },
  { key: "el_18", cat: "elec", name: "138. 建築化照明（コーブ・コーニス照明）納まり", desc: "造作幕板高さ・LED電源点検口", shape: "ceiling", note: "LED電源ボックス点検口確保" },
  { key: "el_19", cat: "elec", name: "139. 停電作業・検電・短絡接地手順図", desc: "開閉器開放・施錠・検電器確認", shape: "valve_line", note: "検電実施・短絡接地器具取付" },
  { key: "el_20", cat: "elec", name: "140. 絶縁抵抗測定（メガー）・回路点検表", desc: "対地電圧150V以下 0.1MΩ以上", shape: "formwork", note: "絶縁抵抗値 基準以上確認" },
  { key: "cs_01", cat: "civil_safety", name: "141. 外部枠組足場・壁つなぎ設置図", desc: "壁つなぎ間隔・手すり中桟・幅木", shape: "scaffold", note: "壁つなぎ・親綱・幅木確認" },
  { key: "cs_02", cat: "civil_safety", name: "142. 落下物防護棚（朝顔）設置詳細", desc: "跳ね出し2.0m以上・角度20°以上", shape: "cantilever", note: "朝顔角度20°以上・隙間養生" },
  { key: "cs_03", cat: "civil_safety", name: "143. 移動式クレーン・敷鉄板養生計画", desc: "アウトリガー最大張出・敷鉄板位置", shape: "crane_plan", note: "アウトリガー最大張出・誘導員" },
  { key: "cs_04", cat: "civil_safety", name: "144. 床開口部養生フタ・手すり設置図", desc: "開口部固定フタ・単管手すり囲い", shape: "opening", note: "開口フタ固定・単管手すり設置" },
  { key: "cs_05", cat: "civil_safety", name: "145. 仮囲い・工事車両出入口誘導配置", desc: "ゲート幅・誘導員2名・回転灯", shape: "plan", note: "歩道歩行者優先・誘導員配置" },
  { key: "cs_06", cat: "civil_safety", name: "146. 水盛り遣り方・仮ベンチマークKBM", desc: "水杭・水貫水平・基準墨出し", shape: "formwork", note: "基準墨・KBM高さ確認" },
  { key: "cs_07", cat: "civil_safety", name: "147. 脚立作業安全ルール（天板乗り禁止）", desc: "開き止めロック・天板から2段目まで", shape: "stair", note: "天板乗り禁止・開き止め確認" },
  { key: "cs_08", cat: "civil_safety", name: "148. フルハーネス安全帯・親綱フック掛け", desc: "腰より高い位置へフック掛け", shape: "beam_joint", note: "親綱フック腰上掛け徹底" },
  { key: "cs_09", cat: "civil_safety", name: "149. 道路側溝（U字溝）・アスファルト舗装", desc: "路盤砕石転圧・表層アスファルト厚", shape: "manhole", note: "路盤転圧・舗装仕上げGL確認" },
  { key: "cs_10", cat: "civil_safety", name: "150. 玉掛け作業・介錯ロープ安全離隔", desc: "吊り荷下立入禁止・介錯ロープ保持", shape: "brace", note: "吊り荷下立入禁止・介錯ロープ" },
  { key: "cs_11", cat: "civil_safety", name: "151. 溝掘削（管路埋設）簡易土留め・矢板", desc: "掘削深さ1.5m以上土留め・昇降設備", shape: "excavation", note: "土留め支保工・昇降はしご設置" },
  { key: "cs_12", cat: "civil_safety", name: "152. ローリングタワー（移動式足場）安全", desc: "アウトリガー張出・キャスターロック", shape: "scaffold", note: "乗車移動禁止・アウトリガー張出" },
  { key: "cs_13", cat: "civil_safety", name: "153. 高所作業車・バケット内安全帯使用", desc: "アウトリガー張り出し・フック掛け", shape: "cantilever", note: "バケット手すり乗り禁止・フック" },
  { key: "cs_14", cat: "civil_safety", name: "154. 重機（バックホウ）旋回半径立入禁止", desc: "カラーコーンバー区画・誘導員合図", shape: "crane_plan", note: "重機旋回範囲内立入禁止" },
  { key: "cs_15", cat: "civil_safety", name: "155. 酸素欠乏・硫化水素危険作業（ピット内）", desc: "入坑前濃度測定・換気ファン連続運転", shape: "manhole", note: "酸素18%以上・硫化水素10ppm以下" },
  { key: "cs_16", cat: "civil_safety", name: "156. 溶接・溶断 火花養生シート・消火器", desc: "不燃シート受け・消火器10m以内配置", shape: "sealing", note: "火気監視員・不燃シート養生" },
  { key: "cs_17", cat: "civil_safety", name: "157. 仮設電気・電工ドラム全引き出しルール", desc: "コード巻き取り発熱防止・漏電遮断器", shape: "piping", note: "ドラムコード全引き出し使用" },
  { key: "cs_18", cat: "civil_safety", name: "158. 架空電線・高圧線近接作業離隔距離", desc: "防護管装着・監視員配置・ブーム制限", shape: "ceiling", note: "高圧線離隔距離確保・監視員配置" },
  { key: "cs_19", cat: "civil_safety", name: "159. 境界杭復元・引照点（控え杭）測量", desc: "2方向以上の引照点距離・角度記録", shape: "plan", note: "境界杭引照点2点以上確保" },
  { key: "cs_20", cat: "civil_safety", name: "160. 仮設階段・昇降設備・手すり幅木設置", desc: "勾配角度・踊り場設置・滑り止め", shape: "stair", note: "昇降階段手すり・滑り止め確認" },
  {"key": "dm_01", "cat": "demo", "name": "161. 解体工事 全体フロー", "desc": "解体 手順 段取り 全体", "shape": "flow_v", "note": "上から順に解体・搬出", "steps": ["事前調査・届出", "仮設・養生", "解体・撤去", "分別・搬出", "整地・完了確認"]},
  {"key": "dm_02", "cat": "demo", "name": "162. 内装解体 手順フロー", "desc": "内装 解体 手順", "shape": "flow_v", "note": "天井→壁→床の順", "steps": ["養生・区画", "天井・照明撤去", "壁・建具撤去", "床仕上げ撤去", "清掃・搬出"]},
  {"key": "dm_03", "cat": "demo", "name": "163. スラブ ブレーカーはつり手順", "desc": "スラブ ブレーカー はつり ガラ", "shape": "breaker_slab", "note": "粉じん・飛散対策"},
  {"key": "dm_04", "cat": "demo", "name": "164. ガラ袋詰め・搬出フロー", "desc": "ガラ 袋詰め 搬出 分別", "shape": "flow_v", "note": "詰め過ぎ・腰注意", "steps": ["はつり・集積", "分別（鉄・コン）", "袋詰め", "台車で搬出", "集積場へ"]},
  {"key": "dm_05", "cat": "demo", "name": "165. ホイストクレーン レール撤去手順", "desc": "ホイスト レール 撤去 出し", "shape": "crane_side", "note": "合図者1人・後ろ確認"},
  {"key": "dm_06", "cat": "demo", "name": "166. 長尺物 撤去・出し動線図", "desc": "長尺物 出し 動線 旋回", "shape": "route_plan", "note": "旋回範囲に人なし"},
  {"key": "dm_07", "cat": "demo", "name": "167. 鉄骨部材 切断・撤去手順", "desc": "鉄骨 切断 溶断 撤去", "shape": "flow_v", "note": "火花養生・消火器", "steps": ["玉掛け・保持", "切断", "吊り下ろし", "搬出", "火気確認"]},
  {"key": "dm_08", "cat": "demo", "name": "168. 配管撤去 手順（閉止・排水）", "desc": "配管 撤去 閉止 排水", "shape": "flow_v", "note": "残圧・残水確認", "steps": ["バルブ閉止", "排水・圧抜き", "切断・撤去", "開口部閉塞", "復旧確認"]},
  {"key": "dm_09", "cat": "demo", "name": "169. 電気設備 撤去・絶縁手順", "desc": "電気 撤去 絶縁 停電", "shape": "flow_v", "note": "検電してから作業", "steps": ["停電・施錠", "検電", "配線撤去", "端末処理", "絶縁確認"]},
  {"key": "dm_10", "cat": "demo", "name": "170. 天井ボード 撤去と落下防止", "desc": "天井 ボード 落下 撤去", "shape": "section", "note": "下に人を入れない"},
  {"key": "dm_11", "cat": "demo", "name": "171. 壁解体 倒壊方向と立入禁止", "desc": "壁 解体 倒壊 立入禁止", "shape": "zone_plan", "note": "倒れる側に立たない"},
  {"key": "dm_12", "cat": "demo", "name": "172. 開口部 養生と落下防止ネット", "desc": "開口 養生 ネット 落下", "shape": "opening", "note": "フタ固定・表示"},
  {"key": "dm_13", "cat": "demo", "name": "173. 粉じん対策 散水・集じん配置", "desc": "粉じん 散水 集じん 防じん", "shape": "plan", "note": "防じんマスク着用"},
  {"key": "dm_14", "cat": "demo", "name": "174. 騒音・振動 作業時間帯の段取り", "desc": "騒音 振動 時間帯 近隣", "shape": "timeline", "note": "近隣への配慮", "items": ["ブレーカー", "切断", "搬出", "清掃"]},
  {"key": "dm_15", "cat": "demo", "name": "175. アスベスト含有材 事前確認フロー", "desc": "アスベスト 事前調査 届出", "shape": "flow_v", "note": "調査結果を掲示", "steps": ["事前調査", "届出・掲示", "隔離・養生", "除去・袋詰め", "完了検査"]},
  {"key": "dm_16", "cat": "demo", "name": "176. 解体材 分別集積場 レイアウト", "desc": "分別 集積場 レイアウト ヤード", "shape": "grid_plan", "note": "品目ごとに区画"},
  {"key": "cr_01", "cat": "crane_work", "name": "177. ホイストクレーン 荷受け手順", "desc": "ホイスト 荷受け 手順", "shape": "flow_v", "note": "荷の横に立つ", "steps": ["合図確認", "吊り上げ", "旋回・移動", "荷受け・設置", "玉外し・後ろ確認"]},
  {"key": "cr_02", "cat": "crane_work", "name": "178. 玉掛け 基本チェック", "desc": "玉掛け チェック ワイヤー", "shape": "checklist", "note": "使用前点検", "items": ["ワイヤー・スリング損傷なし", "シャックル・フック確認", "重心位置の確認", "吊り角度60°以内", "介錯ロープ準備", "合図者の決定"]},
  {"key": "cr_03", "cat": "crane_work", "name": "179. 長尺物 2点吊り・重心位置", "desc": "長尺物 2点吊り 重心 鉄柱", "shape": "crane_side", "note": "重心を挟んで吊る"},
  {"key": "cr_04", "cat": "crane_work", "name": "180. 吊り荷 旋回範囲 立入禁止図", "desc": "旋回範囲 立入禁止 吊り荷", "shape": "zone_plan", "note": "旋回範囲に入らない"},
  {"key": "cr_05", "cat": "crane_work", "name": "181. 合図者・玉掛け・誘導 役割分担", "desc": "合図 玉掛け 誘導 役割", "shape": "org", "note": "合図は1人から", "items": ["合図者", "玉掛け", "誘導・周囲確認", "荷受け"]},
  {"key": "cr_06", "cat": "crane_work", "name": "182. クレーン作業 風速確認フロー", "desc": "クレーン 風速 中止基準", "shape": "flow_v", "note": "強風時は中止", "steps": ["風速確認", "荷の振れ確認", "作業可否判断", "中止・待機"]},
  {"key": "cr_07", "cat": "crane_work", "name": "183. ワイヤーロープ 点検・廃棄基準", "desc": "ワイヤー 点検 廃棄 素線切れ", "shape": "checklist", "note": "素線切れ・摩耗確認", "items": ["素線切れ本数", "摩耗・腐食", "キンク・変形", "端末金具の緩み", "色標・点検記録"]},
  {"key": "cr_08", "cat": "crane_work", "name": "184. スリングベルト 使用前確認", "desc": "スリング ベルト 点検", "shape": "checklist", "note": "切れ・ほつれ確認", "items": ["切れ・ほつれなし", "縫い目・タグ確認", "定格荷重の確認", "角当て使用", "保管状態"]},
  {"key": "cr_09", "cat": "crane_work", "name": "185. シャックル・フック 外れ止め確認", "desc": "シャックル フック 外れ止め", "shape": "checklist", "note": "外れ止め装置確認", "items": ["外れ止め作動", "ピン・ボルト緩み", "変形・摩耗", "定格荷重表示"]},
  {"key": "cr_10", "cat": "crane_work", "name": "186. 荷受け 立ち位置（荷の横）", "desc": "荷受け 立ち位置 横 挟まれ", "shape": "zone_plan", "note": "荷と壁の間に入らない"},
  {"key": "cr_11", "cat": "crane_work", "name": "187. 鉄柱 移動・仮置き手順", "desc": "鉄柱 移動 仮置き 転がり", "shape": "flow_v", "note": "転がり防止・枕木", "steps": ["玉掛け", "移動", "枕木へ仮置き", "転がり止め", "安定確認"]},
  {"key": "cr_12", "cat": "crane_work", "name": "188. クレーン 定期自主検査チェック", "desc": "クレーン 自主検査 点検", "shape": "checklist", "note": "月次・年次点検", "items": ["ワイヤー・フック", "ブレーキ・リミット", "走行・横行", "警報・表示", "点検記録"]},
  {"key": "cr_13", "cat": "crane_work", "name": "189. 玉掛け資格・作業者確認表", "desc": "玉掛け 資格 作業者", "shape": "checklist", "note": "有資格者で作業", "items": ["玉掛け技能講習修了", "クレーン運転資格", "合図者の指名", "作業計画の周知"]},
  {"key": "cr_14", "cat": "crane_work", "name": "190. 地切り・試し吊り 確認手順", "desc": "地切り 試し吊り バランス", "shape": "flow_v", "note": "10cm浮かせて確認", "steps": ["地切り", "バランス確認", "玉掛け直し", "本吊り"]},
  {"key": "sc_01", "cat": "scaffold_work", "name": "191. 枠組足場 組立手順フロー", "desc": "足場 組立 手順 枠組", "shape": "flow_v", "note": "上から順に組立", "steps": ["基礎・ジャッキ", "建枠・筋交い", "布板・手すり", "壁つなぎ", "点検・使用開始"]},
  {"key": "sc_02", "cat": "scaffold_work", "name": "192. 足場 解体手順（上から）", "desc": "足場 解体 上から 手順", "shape": "flow_v", "note": "投げ下ろし禁止", "steps": ["手すり・布板撤去", "建枠解体", "部材荷下ろし", "整理・搬出"]},
  {"key": "sc_03", "cat": "scaffold_work", "name": "193. 足場 点検チェックリスト", "desc": "足場 点検 チェック", "shape": "checklist", "note": "作業開始前点検", "items": ["布板・手すり・幅木", "壁つなぎ・筋交い", "昇降設備", "落下物・整理整頓", "点検票の掲示"]},
  {"key": "sc_04", "cat": "scaffold_work", "name": "194. 移動式足場（ローリングタワー）安全", "desc": "ローリングタワー 移動式足場", "shape": "scaffold", "note": "乗ったまま移動禁止"},
  {"key": "sc_05", "cat": "scaffold_work", "name": "195. 脚立作業 安全ルール図", "desc": "脚立 天板 禁止 安全", "shape": "stair", "note": "天板に乗らない"},
  {"key": "sc_06", "cat": "scaffold_work", "name": "196. 仮設通路・昇降階段 配置図", "desc": "仮設通路 昇降 階段 配置", "shape": "route_plan", "note": "通路幅・手すり確保"},
  {"key": "sc_07", "cat": "scaffold_work", "name": "197. 開口部 手すり・幅木・フタ養生", "desc": "開口 手すり 幅木 フタ", "shape": "handrail", "note": "二段手すり＋幅木"},
  {"key": "sc_08", "cat": "scaffold_work", "name": "198. 親綱・安全帯 フック掛け位置", "desc": "親綱 安全帯 ハーネス フック", "shape": "handrail", "note": "腰より高い位置へ"},
  {"key": "sc_09", "cat": "scaffold_work", "name": "199. 仮囲い・ゲート・誘導員配置", "desc": "仮囲い ゲート 誘導員", "shape": "route_plan", "note": "歩行者優先"},
  {"key": "sc_10", "cat": "scaffold_work", "name": "200. 仮設電気 コード配線・養生", "desc": "仮設電気 コード 養生 転倒", "shape": "piping", "note": "通路横断は養生"},
  {"key": "sc_11", "cat": "scaffold_work", "name": "201. 照明・投光器 配置と照度確認", "desc": "照明 投光器 照度 暗所", "shape": "plan", "note": "足元が見える明るさ"},
  {"key": "sc_12", "cat": "scaffold_work", "name": "202. 養生シート・防音シート 張り手順", "desc": "養生シート 防音 張り", "shape": "flow_v", "note": "隙間・めくれ確認", "steps": ["下地確認", "シート張り", "固定・結束", "隙間点検"]},
  {"key": "ew_01", "cat": "elec_work", "name": "203. 停電作業 LOTO手順", "desc": "LOTO ロックアウト 停電 施錠", "shape": "flow_v", "note": "施錠・表示・検電", "steps": ["停電", "施錠・タグ付け", "検電", "作業", "復電・確認"]},
  {"key": "ew_02", "cat": "elec_work", "name": "204. 分電盤 ブレーカー回路確認図", "desc": "分電盤 ブレーカー 回路", "shape": "panel_box", "note": "回路名表示を確認"},
  {"key": "ew_03", "cat": "elec_work", "name": "205. 検電・絶縁測定 手順", "desc": "検電 絶縁測定 テスター", "shape": "flow_v", "note": "検電器の動作確認", "steps": ["検電器確認", "検電", "絶縁測定", "記録"]},
  {"key": "ew_04", "cat": "elec_work", "name": "206. 仮設配線 コードリール使用ルール", "desc": "コードリール ドラム 全引き出し", "shape": "checklist", "note": "巻いたまま使用禁止", "items": ["コード全引き出し", "漏電遮断器確認", "コード損傷なし", "水濡れ防止"]},
  {"key": "ew_05", "cat": "elec_work", "name": "207. 電動工具 使用前点検", "desc": "電動工具 点検 グラインダー", "shape": "checklist", "note": "カバー・コード確認", "items": ["カバー・砥石確認", "コード・プラグ損傷", "スイッチ動作", "保護具着用"]},
  {"key": "ew_06", "cat": "elec_work", "name": "208. グラインダー 火花・飛散対策", "desc": "グラインダー 火花 飛散 切断", "shape": "zone_plan", "note": "火花の先に人・物なし"},
  {"key": "ew_07", "cat": "elec_work", "name": "209. 溶接作業 火気養生・消火器配置", "desc": "溶接 火気 消火器 養生", "shape": "zone_plan", "note": "消火器を手元に"},
  {"key": "ew_08", "cat": "elec_work", "name": "210. 配線ルート・ケーブルラック図", "desc": "配線 ケーブルラック ルート", "shape": "piping", "note": "支持間隔・離隔"},
  {"key": "ew_09", "cat": "elec_work", "name": "211. 接地（アース）確認チェック", "desc": "接地 アース 抵抗", "shape": "checklist", "note": "接地線の接続確認", "items": ["接地線接続", "端子緩みなし", "接地抵抗測定", "表示確認"]},
  {"key": "ew_10", "cat": "elec_work", "name": "212. 感電防止 保護具・絶縁工具", "desc": "感電 保護具 絶縁手袋", "shape": "checklist", "note": "絶縁用保護具", "items": ["絶縁手袋・靴", "絶縁工具", "検電器", "作業者資格"]},
  {"key": "ew_11", "cat": "elec_work", "name": "213. 停電範囲・関係者周知フロー", "desc": "停電 範囲 周知 連絡", "shape": "flow_v", "note": "関係先へ事前連絡", "steps": ["停電範囲確認", "関係者へ周知", "停電実施", "復電連絡"]},
  {"key": "ew_12", "cat": "elec_work", "name": "214. 照明器具 交換・高所作業手順", "desc": "照明 交換 高所 脚立", "shape": "flow_v", "note": "停電してから交換", "steps": ["停電・検電", "脚立・足場準備", "器具交換", "点灯確認"]},
  {"key": "pp_01", "cat": "pipe_work", "name": "215. バルブ開閉・施錠（LOTO）図", "desc": "バルブ 施錠 LOTO 開閉", "shape": "valve_line", "note": "閉止・施錠・表示"},
  {"key": "pp_02", "cat": "pipe_work", "name": "216. 配管 圧力・残水抜き手順", "desc": "配管 圧抜き 排水 残圧", "shape": "flow_v", "note": "圧力ゼロ確認", "steps": ["バルブ閉止", "ドレン開放", "圧力計ゼロ確認", "切断・作業"]},
  {"key": "pp_03", "cat": "pipe_work", "name": "217. 配管ルート・勾配確認図", "desc": "配管 ルート 勾配 排水", "shape": "slope_pipe", "note": "勾配1/100確認"},
  {"key": "pp_04", "cat": "pipe_work", "name": "218. フランジ接続 ボルト締付手順", "desc": "フランジ ボルト 締付 対角", "shape": "flow_v", "note": "対角に均等締付", "steps": ["ガスケット確認", "仮締め", "対角本締め", "漏れ確認"]},
  {"key": "pp_05", "cat": "pipe_work", "name": "219. 配管支持・吊りバンド間隔図", "desc": "配管 支持 吊りバンド", "shape": "ceiling", "note": "支持間隔を確認"},
  {"key": "pp_06", "cat": "pipe_work", "name": "220. バルブ一覧・開閉状態表", "desc": "バルブ 一覧 開閉 状態", "shape": "checklist", "note": "開閉状態を記録", "items": ["バルブ番号", "開・閉の状態", "施錠の有無", "確認者・日時"]},
  {"key": "pp_07", "cat": "pipe_work", "name": "221. 漏水・漏れ確認チェック", "desc": "漏水 漏れ 確認 圧力", "shape": "checklist", "note": "通水・加圧確認", "items": ["継手部漏れなし", "バルブ部漏れなし", "圧力保持確認", "周囲濡れ確認"]},
  {"key": "pp_08", "cat": "pipe_work", "name": "222. ポンプ・槽 周辺作業手順", "desc": "ポンプ 槽 作業 排水", "shape": "flow_v", "note": "回転部に注意", "steps": ["停止・施錠", "排水・清掃", "作業", "試運転確認"]},
  {"key": "pp_09", "cat": "pipe_work", "name": "223. ピット内作業 酸欠・換気手順", "desc": "ピット 酸欠 換気 測定", "shape": "flow_v", "note": "入坑前に濃度測定", "steps": ["換気開始", "酸素・硫化水素測定", "監視員配置", "入坑・作業", "退坑確認"]},
  {"key": "pp_10", "cat": "pipe_work", "name": "224. 配管切断 火花・残水対策", "desc": "配管 切断 火花 残水", "shape": "zone_plan", "note": "残水・火花対策"},
  {"key": "pp_11", "cat": "pipe_work", "name": "225. 保温・ラッキング 撤去手順", "desc": "保温 ラッキング 撤去 粉じん", "shape": "flow_v", "note": "粉じん対策", "steps": ["養生", "保温材撤去", "袋詰め", "清掃"]},
  {"key": "pp_12", "cat": "pipe_work", "name": "226. 排水溝・桝 清掃と詰まり確認", "desc": "排水溝 桝 清掃 詰まり", "shape": "manhole", "note": "流れを確認"},
  {"key": "ky_01", "cat": "ky", "name": "227. 朝礼・KY 進行フロー", "desc": "朝礼 KY 進行 手順", "shape": "flow_v", "note": "全員で指差し呼称", "steps": ["体調確認", "作業内容説明", "危険予知", "対策・目標決定", "指差し呼称"]},
  {"key": "ky_02", "cat": "ky", "name": "228. KY 4M分析（人・物・環境・管理）", "desc": "KY 4M 分析 危険予知", "shape": "matrix2x2", "note": "4つの視点で洗い出し", "items": ["Man（人）", "Machine（物）", "Media（環境）", "Management（管理）"]},
  {"key": "ky_03", "cat": "ky", "name": "229. ヒヤリ・ハット 報告フロー", "desc": "ヒヤリ ハット 報告", "shape": "flow_v", "note": "小さな気づきを報告", "steps": ["発生・気づき", "職長へ報告", "原因・対策検討", "共有・掲示"]},
  {"key": "ky_04", "cat": "ky", "name": "230. 指差し呼称 基本動作図", "desc": "指差し呼称 基本 動作", "shape": "checklist", "note": "声に出して確認", "items": ["対象を指差す", "声に出す", "耳で聞く", "行動する"]},
  {"key": "ky_05", "cat": "ky", "name": "231. 作業前 点検・確認チェック", "desc": "作業前 点検 確認 チェック", "shape": "checklist", "note": "作業開始前確認", "items": ["足元・通路", "工具・機械", "保護具", "周囲の人・物", "合図・連絡方法"]},
  {"key": "ky_06", "cat": "ky", "name": "232. 転倒防止 足元・通路チェック", "desc": "転倒 足元 通路 コード", "shape": "checklist", "note": "コード・段差・濡れ", "items": ["コード横断なし", "段差・つまずき", "濡れた床・油", "照明の明るさ", "通路の整理整頓"]},
  {"key": "ky_07", "cat": "ky", "name": "233. 台車搬送 安全チェック", "desc": "台車 搬送 動線 誘導", "shape": "cart", "note": "前を見て押す"},
  {"key": "ky_08", "cat": "ky", "name": "234. 長尺物 運搬・旋回チェック", "desc": "長尺物 運搬 旋回 後ろ", "shape": "checklist", "note": "旋回範囲確認", "items": ["後ろ・周囲確認", "誘導者の配置", "経路・置き場確認", "声かけ・合図", "足元確認"]},
  {"key": "ky_09", "cat": "ky", "name": "235. 新規入場者 教育・確認フロー", "desc": "新規入場 教育 受入", "shape": "flow_v", "note": "入場前に教育", "steps": ["書類確認", "現場ルール説明", "危険箇所案内", "保護具確認"]},
  {"key": "ky_10", "cat": "ky", "name": "236. 熱中症 予防・対応フロー", "desc": "熱中症 予防 対応 水分", "shape": "flow_v", "note": "こまめな水分・塩分", "steps": ["水分・塩分補給", "休憩・日陰", "体調確認", "異常時は救急"]},
  {"key": "ky_11", "cat": "ky", "name": "237. 体調確認・朝の健康チェック", "desc": "体調 健康 チェック 朝", "shape": "checklist", "note": "無理をしない", "items": ["睡眠・疲労", "発熱・体調不良", "服薬・飲酒", "朝食・水分"]},
  {"key": "ky_12", "cat": "ky", "name": "238. 保護具 着用チェック表", "desc": "保護具 ヘルメット 安全帯", "shape": "checklist", "note": "作業に合った保護具", "items": ["ヘルメット", "安全帯・ハーネス", "保護メガネ・マスク", "手袋・安全靴", "耳栓（騒音作業）"]},
  {"key": "ky_13", "cat": "ky", "name": "239. 作業手順書 作成フロー", "desc": "作業手順書 作成 手順", "shape": "flow_v", "note": "手順と危険を明記", "steps": ["作業分解", "危険の洗い出し", "対策の決定", "周知・教育"]},
  {"key": "ky_14", "cat": "ky", "name": "240. リスクアセスメント 評価マトリクス", "desc": "リスクアセスメント 評価 優先度", "shape": "matrix2x2", "note": "可能性×重大性", "items": ["可能性：高", "重大性：大", "可能性：低", "重大性：小"]},
  {"key": "ky_15", "cat": "ky", "name": "241. 安全パトロール 指摘・是正フロー", "desc": "パトロール 指摘 是正", "shape": "flow_v", "note": "是正まで確認", "steps": ["巡視・指摘", "是正指示", "是正実施", "確認・記録"]},
  {"key": "ky_16", "cat": "ky", "name": "242. 昼の再KY 30秒チェック", "desc": "昼 再KY 30秒 チェック", "shape": "checklist", "note": "午後の作業前に", "items": ["足元よし", "後ろよし", "動線よし", "体調よし"]},
  {"key": "pr_01", "cat": "process", "name": "243. 1日の作業段取りフロー", "desc": "段取り 1日 工程 朝礼", "shape": "flow_v", "note": "朝礼から片付けまで", "steps": ["朝礼・KY", "作業開始", "昼の再KY", "作業・片付け", "終礼・報告"]},
  {"key": "pr_02", "cat": "process", "name": "244. 週間工程 バーチャート雛形", "desc": "週間 工程 バーチャート", "shape": "timeline", "note": "曜日ごとに計画", "items": ["月：準備", "火：解体", "水：搬出", "木：確認", "金：片付け"]},
  {"key": "pr_03", "cat": "process", "name": "245. 作業順序 ネットワーク図雛形", "desc": "ネットワーク 工程 順序", "shape": "flow_h", "note": "先行作業を明確に", "steps": ["準備", "解体", "搬出", "確認"]},
  {"key": "pr_04", "cat": "process", "name": "246. 段取り替え・作業切替チェック", "desc": "段取り替え 切替 チェック", "shape": "checklist", "note": "切替時の確認", "items": ["前作業の片付け", "工具・資材入替", "危険箇所の再確認", "役割分担の変更"]},
  {"key": "pr_05", "cat": "process", "name": "247. 資材搬入 タイミング計画", "desc": "搬入 タイミング 計画 資材", "shape": "timeline", "note": "置き場と順番", "items": ["搬入", "仮置き", "使用", "残材搬出"]},
  {"key": "pr_06", "cat": "process", "name": "248. 作業エリア 区画・動線計画図", "desc": "区画 動線 計画 エリア", "shape": "route_plan", "note": "人と物の動線分離"},
  {"key": "pr_07", "cat": "process", "name": "249. 人員配置・役割分担表", "desc": "人員 配置 役割分担", "shape": "org", "note": "当日の体制", "items": ["職長", "作業員A", "作業員B", "誘導員"]},
  {"key": "pr_08", "cat": "process", "name": "250. 工程遅延 挽回策検討フロー", "desc": "遅延 挽回 工程 対策", "shape": "flow_v", "note": "原因を特定して対策", "steps": ["遅延原因の特定", "影響範囲確認", "挽回策決定", "関係者へ連絡"]},
  {"key": "pr_09", "cat": "process", "name": "251. 天候による作業変更 判断フロー", "desc": "天候 変更 判断 雨 風", "shape": "flow_v", "note": "基準で判断", "steps": ["予報確認", "作業可否判断", "代替作業へ切替", "周知"]},
  {"key": "pr_10", "cat": "process", "name": "252. 検査・立会い 段取りチェック", "desc": "検査 立会い 段取り", "shape": "checklist", "note": "検査前の準備", "items": ["検査項目の確認", "書類・写真準備", "立会い者連絡", "是正対応準備"]},
  {"key": "pr_11", "cat": "process", "name": "253. 写真記録 撮影ポイント計画", "desc": "写真 記録 撮影 ポイント", "shape": "checklist", "note": "撮り忘れ防止", "items": ["作業前", "作業中", "完了後", "寸法・表示入り"]},
  {"key": "pr_12", "cat": "process", "name": "254. 引継ぎ・申し送り事項フロー", "desc": "引継ぎ 申し送り 連絡", "shape": "flow_v", "note": "翌日へ確実に伝達", "steps": ["本日の進捗", "残作業・注意点", "資材・工具の状態", "翌日の予定"]},
  {"key": "ca_01", "cat": "carry", "name": "255. 台車2台 長物運搬図", "desc": "台車 長物 2台 運搬 誘導", "shape": "cart", "note": "誘導者をつける"},
  {"key": "ca_02", "cat": "carry", "name": "256. 搬入経路・ゲート誘導図", "desc": "搬入 経路 ゲート 誘導", "shape": "route_plan", "note": "歩行者優先で誘導"},
  {"key": "ca_03", "cat": "carry", "name": "257. トラック 積込み・荷崩れ防止", "desc": "トラック 積込み 荷崩れ 固縛", "shape": "flow_v", "note": "固縛・シート掛け", "steps": ["積込み順序", "荷崩れ防止", "固縛確認", "出発前確認"]},
  {"key": "ca_04", "cat": "carry", "name": "258. フォークリフト 作業安全図", "desc": "フォークリフト 安全 旋回", "shape": "zone_plan", "note": "旋回範囲立入禁止"},
  {"key": "ca_05", "cat": "carry", "name": "259. 重量物 手運び・腰痛防止", "desc": "重量物 手運び 腰痛 2人", "shape": "checklist", "note": "無理な手運び禁止", "items": ["重量の確認", "2人以上で運ぶ", "持ち方・姿勢", "経路の確認"]},
  {"key": "ca_06", "cat": "carry", "name": "260. 搬出ダストシュート 配置図", "desc": "ダストシュート 搬出 落下", "shape": "section", "note": "下部立入禁止"},
  {"key": "ca_07", "cat": "carry", "name": "261. 集積場から積込み 動線図", "desc": "集積場 積込み 動線", "shape": "route_plan", "note": "動線の交錯防止"},
  {"key": "ca_08", "cat": "carry", "name": "262. エレベーター・リフト 搬入計画", "desc": "エレベーター リフト 搬入 養生", "shape": "flow_v", "note": "養生・重量確認", "steps": ["寸法・重量確認", "養生", "搬入", "原状回復確認"]},
  {"key": "ca_09", "cat": "carry", "name": "263. 階段搬入 寸法・旋回確認図", "desc": "階段 搬入 寸法 旋回", "shape": "stair", "note": "踊り場の旋回確認"},
  {"key": "ca_10", "cat": "carry", "name": "264. 仮置き場 整理・通路確保図", "desc": "仮置き 整理 通路 確保", "shape": "grid_plan", "note": "通路幅を確保"},
  {"key": "ca_11", "cat": "carry", "name": "265. 廃材搬出 分別・計量フロー", "desc": "廃材 搬出 分別 計量 マニフェスト", "shape": "flow_v", "note": "マニフェスト確認", "steps": ["分別", "積込み", "計量", "マニフェスト交付"]},
  {"key": "ca_12", "cat": "carry", "name": "266. 車両誘導・バック時の安全", "desc": "車両 誘導 バック 後方", "shape": "checklist", "note": "誘導員と合図統一", "items": ["誘導員配置", "合図の統一", "後方確認", "歩行者確認"]},
  {"key": "ck_01", "cat": "check", "name": "267. 工具・機械 日常点検表", "desc": "工具 機械 日常点検", "shape": "checklist", "note": "使用前に点検", "items": ["外観・損傷", "コード・プラグ", "動作確認", "安全装置", "点検記録"]},
  {"key": "ck_02", "cat": "check", "name": "268. ブレーカー（はつり機）点検", "desc": "ブレーカー はつり 点検 ノミ", "shape": "checklist", "note": "ノミ・ホース確認", "items": ["ノミの摩耗・緩み", "ホース・継手漏れ", "グリップ・防振", "保護具準備"]},
  {"key": "ck_03", "cat": "check", "name": "269. コンプレッサー 点検チェック", "desc": "コンプレッサー 点検 圧力", "shape": "checklist", "note": "圧力・ドレン確認", "items": ["圧力計・安全弁", "ドレン排水", "ホース損傷", "オイル量"]},
  {"key": "ck_04", "cat": "check", "name": "270. 発電機 使用前点検", "desc": "発電機 点検 燃料 排気", "shape": "checklist", "note": "排気・換気に注意", "items": ["燃料・オイル", "排気方向・換気", "接地・漏電遮断", "コード損傷"]},
  {"key": "ck_05", "cat": "check", "name": "271. 溶接機 点検チェック", "desc": "溶接機 点検 ケーブル", "shape": "checklist", "note": "ケーブル・ホルダー", "items": ["ケーブル損傷", "ホルダー絶縁", "接地確認", "消火器配置"]},
  {"key": "ck_06", "cat": "check", "name": "272. 玉掛け用具 点検表", "desc": "玉掛け 用具 点検 ワイヤー", "shape": "checklist", "note": "色標で点検済表示", "items": ["ワイヤー", "スリングベルト", "シャックル", "フック・外れ止め"]},
  {"key": "ck_07", "cat": "check", "name": "273. 足場・脚立 点検表", "desc": "足場 脚立 点検", "shape": "checklist", "note": "作業前点検", "items": ["布板・手すり", "脚立の開き止め", "昇降設備", "整理整頓"]},
  {"key": "ck_08", "cat": "check", "name": "274. 消火器 配置・点検チェック", "desc": "消火器 配置 点検 期限", "shape": "checklist", "note": "期限・圧力確認", "items": ["設置場所の表示", "使用期限", "圧力計", "周囲の障害物なし"]},
  {"key": "ck_09", "cat": "check", "name": "275. 救急箱・AED 設置場所確認", "desc": "救急箱 AED 設置場所", "shape": "plan", "note": "場所を全員で共有"},
  {"key": "ck_10", "cat": "check", "name": "276. 車両 始業前点検チェック", "desc": "車両 始業前 点検 トラック", "shape": "checklist", "note": "出発前に点検", "items": ["タイヤ・灯火", "ブレーキ・ハンドル", "燃料・オイル", "積荷の固縛"]},
  {"key": "ck_11", "cat": "check", "name": "277. 計測器 校正・動作確認", "desc": "計測器 校正 レベル 距離計", "shape": "checklist", "note": "精度確認", "items": ["電池残量", "校正期限", "基準点で確認", "記録"]},
  {"key": "ck_12", "cat": "check", "name": "278. 終業時 片付け・火気確認表", "desc": "終業 片付け 火気 確認", "shape": "checklist", "note": "火の元・施錠確認", "items": ["火気・電源OFF", "工具の収納", "通路・整理整頓", "施錠・消灯"]},
  {"key": "em_01", "cat": "emerg", "name": "279. 緊急時 連絡フロー（119・110）", "desc": "緊急 連絡 119 110 救急", "shape": "flow_v", "note": "まず安全確保と通報", "steps": ["安全確保", "119・110通報", "職長・会社へ連絡", "現場保存・記録"]},
  {"key": "em_02", "cat": "emerg", "name": "280. 避難経路・集合場所 図", "desc": "避難 経路 集合場所", "shape": "route_plan", "note": "集合場所を共有"},
  {"key": "em_03", "cat": "emerg", "name": "281. 火災発生時 初期消火フロー", "desc": "火災 消火 初期 避難", "shape": "flow_v", "note": "無理せず避難優先", "steps": ["発見・大声で知らせる", "初期消火", "避難・通報", "集合・点呼"]},
  {"key": "em_04", "cat": "emerg", "name": "282. 地震発生時 行動フロー", "desc": "地震 行動 避難 落下物", "shape": "flow_v", "note": "落下物から離れる", "steps": ["身の安全確保", "火気・機械停止", "避難", "点呼・安否確認"]},
  {"key": "em_05", "cat": "emerg", "name": "283. 負傷者 発見時 対応フロー", "desc": "負傷 救急 対応 AED", "shape": "flow_v", "note": "AEDと救急要請", "steps": ["安全確保", "意識・呼吸確認", "119・AED手配", "応急処置"]},
  {"key": "em_06", "cat": "emerg", "name": "284. 熱中症 重症時 対応フロー", "desc": "熱中症 重症 救急 冷却", "shape": "flow_v", "note": "冷やして救急要請", "steps": ["日陰へ移動", "体を冷やす", "水分補給", "救急要請"]},
  {"key": "em_07", "cat": "emerg", "name": "285. 停電・設備異常時 対応フロー", "desc": "停電 異常 対応 連絡", "shape": "flow_v", "note": "原因確認と連絡", "steps": ["安全確認", "関係者へ連絡", "原因調査", "復旧・再開判断"]},
  {"key": "em_08", "cat": "emerg", "name": "286. 漏水・溢水時 対応フロー", "desc": "漏水 溢水 止水 排水", "shape": "flow_v", "note": "止水を最優先", "steps": ["止水バルブ閉止", "排水・養生", "関係者へ連絡", "復旧確認"]},
  {"key": "em_09", "cat": "emerg", "name": "287. 強風・台風接近時 養生チェック", "desc": "強風 台風 養生 飛散", "shape": "checklist", "note": "飛散防止の固定", "items": ["シート・資材固定", "足場の確認", "クレーン待機姿勢", "排水溝の確認"]},
  {"key": "em_10", "cat": "emerg", "name": "288. 緊急連絡先 一覧表雛形", "desc": "緊急 連絡先 一覧 電話", "shape": "checklist", "note": "見える場所に掲示", "items": ["職長・会社", "元請・監理", "病院・消防", "警察・労基署"]},
  {"key": "og_01", "cat": "org", "name": "289. 現場組織図 雛形（元請〜協力会社）", "desc": "組織図 体制 元請 協力会社", "shape": "org", "note": "指揮命令系統", "items": ["現場代理人", "職長", "作業員", "誘導員"]},
  {"key": "og_02", "cat": "org", "name": "290. 施工体系図 雛形", "desc": "施工体系図 下請 体制", "shape": "org", "note": "下請関係を明示", "items": ["元請", "一次下請", "二次下請", "作業員"]},
  {"key": "og_03", "cat": "org", "name": "291. 作業班 体制・役割分担図", "desc": "作業班 体制 役割", "shape": "org", "note": "当日の班体制", "items": ["班長", "作業員A", "作業員B", "見習い"]},
  {"key": "og_04", "cat": "org", "name": "292. 緊急時 連絡体制図", "desc": "緊急 連絡体制 図", "shape": "org", "note": "連絡順序を明示", "items": ["発見者", "職長", "会社・元請", "消防・病院"]},
  {"key": "og_05", "cat": "org", "name": "293. 朝礼 司会・伝達 体制図", "desc": "朝礼 司会 伝達 体制", "shape": "org", "note": "伝達漏れ防止", "items": ["司会（職長）", "各班長", "作業員", "新規入場者"]},
  {"key": "og_06", "cat": "org", "name": "294. 資格者 配置一覧表", "desc": "資格者 配置 一覧 玉掛け", "shape": "checklist", "note": "有資格者を配置", "items": ["玉掛け", "クレーン運転", "電気工事士", "足場組立等作業主任者"]},
  {"key": "og_07", "cat": "org", "name": "295. 作業主任者・指揮者 配置図", "desc": "作業主任者 指揮者 配置", "shape": "org", "note": "指揮者を明確に", "items": ["作業主任者", "指揮者", "合図者", "監視員"]},
  {"key": "og_08", "cat": "org", "name": "296. 打合せ・協議 記録フロー", "desc": "打合せ 協議 記録 議事録", "shape": "flow_v", "note": "決定事項を記録", "steps": ["議題整理", "協議・決定", "記録作成", "関係者へ配布"]},
  {"key": "mt_01", "cat": "mat", "name": "297. 資材数量 集計表雛形", "desc": "資材 数量 集計 表", "shape": "checklist", "note": "品目ごとに集計", "items": ["品名・規格", "数量・単位", "搬入日", "残数量"]},
  {"key": "mt_02", "cat": "mat", "name": "298. ガラ袋 数量・重量管理表", "desc": "ガラ袋 数量 重量 管理", "shape": "checklist", "note": "袋数と重量を記録", "items": ["袋数", "概算重量", "搬出日", "搬出先"]},
  {"key": "mt_03", "cat": "mat", "name": "299. 鉄スクラップ 計量・搬出記録", "desc": "鉄 スクラップ 計量 搬出", "shape": "flow_v", "note": "計量伝票を保管", "steps": ["集積", "積込み", "計量", "伝票保管"]},
  {"key": "mt_04", "cat": "mat", "name": "300. 資材置場 レイアウト図", "desc": "資材置場 レイアウト 配置", "shape": "grid_plan", "note": "品目ごとに区画"},
  {"key": "mt_05", "cat": "mat", "name": "301. 工具・備品 貸出管理表", "desc": "工具 備品 貸出 管理", "shape": "checklist", "note": "貸出・返却を記録", "items": ["工具名", "貸出者・日時", "返却確認", "損傷の有無"]},
  {"key": "mt_06", "cat": "mat", "name": "302. 消耗品 在庫確認チェック", "desc": "消耗品 在庫 確認 補充", "shape": "checklist", "note": "切らす前に補充", "items": ["砥石・刃物", "袋・シート", "保護具予備", "燃料・オイル"]},
  {"key": "mt_07", "cat": "mat", "name": "303. 搬入資材 検収チェック", "desc": "搬入 検収 資材 数量", "shape": "checklist", "note": "数量・損傷確認", "items": ["品名・数量", "損傷・汚れ", "納品書照合", "置き場へ移動"]},
  {"key": "mt_08", "cat": "mat", "name": "304. 残材・端材 整理フロー", "desc": "残材 端材 整理 処分", "shape": "flow_v", "note": "使える物と処分を分別", "steps": ["分別", "再利用可否", "集積", "処分・搬出"]},
  {"key": "mt_09", "cat": "mat", "name": "305. 材料ロス・歩留まり検討図", "desc": "ロス 歩留まり 材料 検討", "shape": "matrix2x2", "note": "ロスの原因分析", "items": ["切断ロス", "破損", "数量過多", "保管不良"]},
  {"key": "mt_10", "cat": "mat", "name": "306. 発注・手配 リードタイム表", "desc": "発注 手配 納期 リードタイム", "shape": "timeline", "note": "納期から逆算", "items": ["発注", "製作・配送", "搬入", "使用開始"]},
  {"key": "wt_01", "cat": "weather", "name": "307. 雨天作業 滑り・感電対策チェック", "desc": "雨天 滑り 感電 対策", "shape": "checklist", "note": "濡れた床・電気注意", "items": ["足元の滑り", "電動工具の感電", "養生・排水", "視界の確保"]},
  {"key": "wt_02", "cat": "weather", "name": "308. 強風時 作業中止判断フロー", "desc": "強風 中止 判断 クレーン", "shape": "flow_v", "note": "基準風速で判断", "steps": ["風速確認", "作業別基準照合", "中止・待機判断", "再開確認"]},
  {"key": "wt_03", "cat": "weather", "name": "309. 猛暑日 熱中症対策チェック", "desc": "猛暑 熱中症 対策 WBGT", "shape": "checklist", "note": "WBGTで管理", "items": ["WBGT測定", "水分・塩分", "休憩・日陰", "体調確認"]},
  {"key": "wt_04", "cat": "weather", "name": "310. 冬季 凍結・転倒対策チェック", "desc": "冬季 凍結 転倒 滑り", "shape": "checklist", "note": "朝の凍結に注意", "items": ["通路の凍結", "水たまり・霜", "靴底の確認", "融雪・砂まき"]},
  {"key": "wt_05", "cat": "weather", "name": "311. 降雪時 除雪・作業判断フロー", "desc": "降雪 除雪 判断 積雪", "shape": "flow_v", "note": "積雪・凍結確認", "steps": ["積雪量確認", "除雪・融雪", "作業可否判断", "通勤・搬入影響"]},
  {"key": "wt_06", "cat": "weather", "name": "312. 台風前 養生・固定チェック", "desc": "台風 養生 固定 飛散", "shape": "checklist", "note": "飛散物ゼロへ", "items": ["シート・看板固定", "資材の結束", "足場確認", "排水確保"]},
  {"key": "wt_07", "cat": "weather", "name": "313. 夕方・暗所 照明確保チェック", "desc": "暗所 照明 夕方 日没", "shape": "checklist", "note": "日没前に照明準備", "items": ["投光器配置", "足元の明るさ", "反射ベスト", "作業終了時刻"]},
  {"key": "wt_08", "cat": "weather", "name": "314. 梅雨時期 湿気・カビ養生対策", "desc": "梅雨 湿気 養生 防湿", "shape": "checklist", "note": "材料を濡らさない", "items": ["シート養生", "換気", "排水確認", "電気設備の防湿"]},
  {"key": "wt_09", "cat": "weather", "name": "315. 花粉・粉じん時期 保護具チェック", "desc": "花粉 粉じん マスク 保護具", "shape": "checklist", "note": "マスク・メガネ", "items": ["防じんマスク", "保護メガネ", "洗眼・うがい", "体調確認"]},
  {"key": "wt_10", "cat": "weather", "name": "316. 季節別 服装・保護具 早見表", "desc": "季節 服装 保護具 早見", "shape": "matrix2x2", "note": "季節に合った装備", "items": ["春・秋：標準", "夏：熱中症対策", "冬：防寒・凍結", "雨：雨具・長靴"]},
];

const CAT_LABEL = new Map(PRESET_CATEGORIES.map((c) => [c.id, c.label]));

/** 略図プリセット一覧（316種＋blank） */
export const PRESETS: PresetDef[] = PRESET_RAW.map((p) => ({
  key: p.key,
  cat: p.cat,
  catLabel: CAT_LABEL.get(p.cat) || p.cat,
  name: p.name,
  desc: p.desc,
  note: p.note,
}));

const SHAPE_BY_KEY = new Map(PRESET_RAW.map((p) => [p.key, p.shape]));
const RAW_BY_KEY = new Map(PRESET_RAW.map((p) => [p.key, p]));

/** プリセットの図形種別（shapeキー）。未知のキーは undefined */
export function presetShapeOf(key: string): string | undefined {
  return SHAPE_BY_KEY.get(key);
}

// ---------- PC版ヘルパーの DrawEl 翻訳 ----------
interface Ctx {
  dx: number;
  dy: number;
  els: DrawEl[];
}

const C_DARK = "#0f172a";
const C_RED = "#dc2626";
const C_BLUE = "#2563eb";
const C_GRAY = "#64748b";
const C_GREEN = "#059669";

function lineStyleOf(ls: string): Partial<DrawEl> {
  if (ls === "dashed") return { lineStyle: "dashed" };
  if (ls === "dashdot" || ls === "dashdot2") return { lineStyle: "dashed", pcLineStyle: ls };
  if (ls === "solid") return { lineStyle: "solid" };
  return { lineStyle: "solid", pcLineStyle: ls };
}

function arrowOf(a: string): { on: boolean; pc?: string } {
  if (!a || a === "none") return { on: false };
  if (a === "filled") return { on: true };
  return { on: true, pc: a };
}

function L(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, col = C_DARK, sw = 4, ls = "solid", a1 = "none", a2 = "none"): void {
  const s = arrowOf(a1);
  const e = arrowOf(a2);
  const el: DrawEl = {
    id: uid("el"),
    kind: "line",
    x: Math.min(x1, x2) + ctx.dx,
    y: Math.min(y1, y2) + ctx.dy,
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
    x1: x1 + ctx.dx,
    y1: y1 + ctx.dy,
    x2: x2 + ctx.dx,
    y2: y2 + ctx.dy,
    color: col,
    strokeWidth: sw,
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
    arrowStart: s.on,
    arrowEnd: e.on,
    ...lineStyleOf(ls),
  } as DrawEl;
  if (s.pc) el.pcArrowStart = s.pc;
  if (e.pc) el.pcArrowEnd = e.pc;
  ctx.els.push(el);
}

function R(ctx: Ctx, x: number, y: number, w: number, h: number, col = C_DARK, sw = 4, ls = "solid", fillTint = false): void {
  ctx.els.push({
    id: uid("el"),
    kind: "rect",
    x: x + ctx.dx,
    y: y + ctx.dy,
    w,
    h,
    color: col,
    strokeWidth: sw,
    fillColor: fillTint ? col : null,
    fillOpacity: fillTint ? 14 : 100,
    opacity: 100,
    layerId: "L1",
    ...lineStyleOf(ls),
  } as DrawEl);
}

function C(ctx: Ctx, x: number, y: number, w: number, h: number, col = C_BLUE, sw = 4, fillTint = true): void {
  ctx.els.push({
    id: uid("el"),
    kind: "circle",
    x: x + ctx.dx,
    y: y + ctx.dy,
    w,
    h,
    color: col,
    strokeWidth: sw,
    lineStyle: "solid",
    fillColor: fillTint ? col : null,
    fillOpacity: fillTint ? 14 : 100,
    opacity: 100,
    layerId: "L1",
  } as DrawEl);
}

function H(ctx: Ctx, x: number, y: number, w: number, h: number, pat = "diag45", col = C_GRAY): void {
  const el: DrawEl = {
    id: uid("el"),
    kind: "hatch",
    x: x + ctx.dx,
    y: y + ctx.dy,
    w,
    h,
    color: col,
    strokeWidth: 2,
    lineStyle: "solid",
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
    hatchPattern: pat === "dots" || pat === "concrete" || pat === "gravel" ? "dots" : "diag",
    hatchSpacing: 14,
  } as DrawEl;
  if (pat !== "diag45" && pat !== "dots") el.pcHatchPattern = pat;
  ctx.els.push(el);
}

function LD(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, text: string, col = C_RED): void {
  const tip = { x: x1 + ctx.dx, y: y1 + ctx.dy };
  const elbow = { x: x2 + ctx.dx, y: y2 + ctx.dy };
  const dir = elbow.x >= tip.x ? 1 : -1;
  const shelfW = Math.max(70, approxTextWidth(text, 17) + 16);
  const pts = [tip, elbow, { x: elbow.x + dir * shelfW, y: elbow.y }];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  ctx.els.push({
    id: uid("el"),
    kind: "leader",
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
    points: pts,
    text,
    fontSize: 17,
    fontBold: true,
    color: col,
    strokeWidth: 3.5,
    lineStyle: "solid",
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
    arrowStart: true,
    arrowEnd: false,
  } as DrawEl);
}

function T(ctx: Ctx, x: number, y: number, text: string, col = C_DARK, fontSize = 21, boxStyle = "solid"): void {
  ctx.els.push({
    id: uid("el"),
    kind: "text",
    x: x + ctx.dx,
    y: y + ctx.dy - fontSize,
    w: approxTextWidth(text, fontSize) + 12,
    h: fontSize * 1.25 + 8,
    text,
    fontSize,
    fontBold: true,
    textAlign: "tl",
    textBoxStyle: boxStyle,
    color: col,
    strokeWidth: 3.5,
    lineStyle: "solid",
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
  } as DrawEl);
}

function CL(ctx: Ctx, x: number, y: number, w: number, h: number, col = C_RED): void {
  ctx.els.push({
    id: uid("el"),
    kind: "cloud",
    x: x + ctx.dx,
    y: y + ctx.dy,
    w,
    h,
    color: col,
    strokeWidth: 3.5,
    lineStyle: "solid",
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
  } as DrawEl);
}

function D(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, text: string, col = C_BLUE, ext = "arrow_in"): void {
  ctx.els.push({
    id: uid("el"),
    kind: "dimension",
    x: Math.min(x1, x2) + ctx.dx,
    y: Math.min(y1, y2) + ctx.dy,
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
    x1: x1 + ctx.dx,
    y1: y1 + ctx.dy,
    x2: x2 + ctx.dx,
    y2: y2 + ctx.dy,
    offset: 0,
    dimText: text,
    dimExtStyle: ext,
    dimGuideStyle: "short",
    color: col,
    strokeWidth: 2.5,
    lineStyle: "solid",
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
  } as DrawEl);
}

// ---------- shape 生成（PC版 buildPresetObjectsUnique の移植） ----------
function buildShape(ctx: Ctx, shape: string, labelMain: string, subNote: string, meta?: PresetRaw): void {
  const c = C_DARK;
  const r = C_RED;
  const b = C_BLUE;
  const gy = C_GRAY;
  const gr = C_GREEN;
  switch (shape) {
    case "plan":
      L(ctx, 120, 280, 840, 280, b, 3, "dashdot"); L(ctx, 480, 60, 480, 500, b, 3, "dashdot"); R(ctx, 280, 150, 400, 260, c, 4); D(ctx, 280, 445, 680, 445, "W=4,000"); T(ctx, 40, 42, labelMain); LD(ctx, 560, 240, 690, 120, subNote);
      return;
    case "footing":
      R(ctx, 240, 320, 480, 95, c, 4); R(ctx, 410, 130, 140, 190, c, 4); H(ctx, 220, 415, 520, 36, "concrete", gy); H(ctx, 220, 451, 520, 44, "gravel", gy); D(ctx, 240, 515, 720, 515, "B=2,400"); T(ctx, 40, 42, labelMain); LD(ctx, 550, 250, 680, 150, subNote);
      return;
    case "strip_footing":
      R(ctx, 280, 340, 400, 80, c, 4); R(ctx, 440, 140, 80, 200, c, 4); H(ctx, 260, 420, 440, 40, "gravel", gy); D(ctx, 440, 115, 520, 115, "150"); T(ctx, 40, 42, labelMain); LD(ctx, 520, 240, 660, 160, subNote);
      return;
    case "mat":
      R(ctx, 180, 310, 600, 110, c, 4); R(ctx, 410, 160, 140, 150, c, 4); L(ctx, 200, 335, 760, 335, r, 3.5); L(ctx, 200, 395, 760, 395, b, 3.5); T(ctx, 40, 42, labelMain); LD(ctx, 600, 335, 700, 200, subNote);
      return;
    case "pile":
      R(ctx, 240, 130, 480, 160, c, 4); R(ctx, 380, 290, 200, 200, gy, 4, "solid", true); L(ctx, 415, 165, 415, 360, r, 4.5); L(ctx, 545, 165, 545, 360, r, 4.5); T(ctx, 40, 42, labelMain); LD(ctx, 545, 240, 680, 150, subNote);
      return;
    case "retaining":
      L(ctx, 280, 110, 340, 110, c, 4); L(ctx, 340, 110, 380, 360, c, 4); L(ctx, 380, 360, 680, 360, c, 4); L(ctx, 680, 360, 680, 430, c, 4); L(ctx, 280, 430, 680, 430, c, 4); L(ctx, 280, 110, 280, 430, c, 4); T(ctx, 40, 42, labelMain); LD(ctx, 365, 260, 540, 180, subNote);
      return;
    case "excavation":
      L(ctx, 120, 160, 240, 160, c, 4); L(ctx, 240, 160, 340, 400, c, 4); L(ctx, 340, 400, 620, 400, c, 4); L(ctx, 620, 400, 720, 160, c, 4); L(ctx, 720, 160, 840, 160, c, 4); H(ctx, 340, 400, 280, 45, "gravel", gy); T(ctx, 40, 42, labelMain); LD(ctx, 290, 280, 130, 230, subNote);
      return;
    case "rebar":
      R(ctx, 260, 110, 440, 350, c, 4); R(ctx, 310, 160, 340, 250, r, 4); C(ctx, 315, 165, 22, 22, r); C(ctx, 623, 165, 22, 22, r); C(ctx, 315, 383, 22, 22, r); C(ctx, 623, 383, 22, 22, r); D(ctx, 260, 280, 310, 280, "40"); T(ctx, 40, 42, labelMain); LD(ctx, 310, 220, 120, 170, subNote, b);
      return;
    case "beam_joint":
      R(ctx, 360, 90, 200, 400, c, 4); R(ctx, 160, 210, 640, 150, c, 4); L(ctx, 240, 210, 240, 360, r, 3); L(ctx, 280, 210, 280, 360, r, 3); L(ctx, 640, 210, 640, 360, r, 3); L(ctx, 680, 210, 680, 360, r, 3); T(ctx, 40, 42, labelMain); LD(ctx, 640, 260, 700, 140, subNote);
      return;
    case "wall_rebar":
      R(ctx, 220, 120, 520, 340, c, 4); L(ctx, 280, 120, 280, 460, b, 2.5); L(ctx, 360, 120, 360, 460, b, 2.5); L(ctx, 440, 120, 440, 460, b, 2.5); L(ctx, 520, 120, 520, 460, b, 2.5); L(ctx, 600, 120, 600, 460, b, 2.5); L(ctx, 220, 200, 740, 200, b, 2.5); L(ctx, 220, 290, 740, 290, b, 2.5); L(ctx, 220, 380, 740, 380, b, 2.5); T(ctx, 40, 42, labelMain); LD(ctx, 520, 290, 680, 160, subNote);
      return;
    case "rebar_lap":
      L(ctx, 160, 260, 560, 260, c, 5); L(ctx, 400, 285, 800, 285, r, 5); D(ctx, 400, 330, 560, 330, "継手長 40d"); T(ctx, 40, 42, labelMain); LD(ctx, 480, 260, 600, 160, subNote);
      return;
    case "cantilever":
      R(ctx, 200, 110, 140, 360, c, 4); R(ctx, 340, 210, 380, 80, c, 4); L(ctx, 240, 228, 700, 228, r, 4); T(ctx, 40, 42, labelMain); LD(ctx, 540, 228, 650, 140, subNote);
      return;
    case "formwork":
      R(ctx, 360, 120, 180, 340, c, 4); L(ctx, 300, 200, 600, 200, b, 3); L(ctx, 300, 300, 600, 300, b, 3); L(ctx, 300, 400, 600, 400, b, 3); T(ctx, 40, 42, labelMain); LD(ctx, 540, 200, 670, 140, subNote);
      return;
    case "bolt_plate":
      R(ctx, 200, 210, 560, 140, c, 4); R(ctx, 340, 225, 280, 110, b, 3.5); C(ctx, 375, 245, 18, 18, r); C(ctx, 375, 295, 18, 18, r); C(ctx, 565, 245, 18, 18, r); C(ctx, 565, 295, 18, 18, r); T(ctx, 40, 42, labelMain); LD(ctx, 565, 245, 690, 150, subNote);
      return;
    case "deck_stud":
      L(ctx, 140, 340, 260, 340, c, 4); L(ctx, 260, 340, 300, 280, c, 4); L(ctx, 300, 280, 440, 280, c, 4); L(ctx, 440, 280, 480, 340, c, 4); L(ctx, 480, 340, 620, 340, c, 4); L(ctx, 370, 280, 370, 190, r, 5); R(ctx, 355, 180, 30, 12, r, 3, "solid", true); T(ctx, 40, 42, labelMain); LD(ctx, 385, 210, 560, 150, subNote);
      return;
    case "brace":
      R(ctx, 220, 120, 520, 340, c, 4); L(ctx, 220, 120, 740, 460, r, 3.5); L(ctx, 740, 120, 220, 460, r, 3.5); T(ctx, 40, 42, labelMain); LD(ctx, 580, 230, 700, 150, subNote);
      return;
    case "parapet":
      R(ctx, 180, 360, 580, 90, c, 4); R(ctx, 640, 160, 120, 200, c, 4); L(ctx, 180, 354, 634, 354, b, 4); L(ctx, 634, 354, 634, 180, b, 4); D(ctx, 590, 180, 590, 354, "H≥300"); T(ctx, 40, 42, labelMain); LD(ctx, 634, 240, 420, 150, subNote);
      return;
    case "sealing":
      R(ctx, 220, 140, 210, 300, c, 4); R(ctx, 510, 140, 210, 300, c, 4); R(ctx, 430, 200, 80, 140, b, 3.5, "solid", true); H(ctx, 430, 340, 80, 60, "dots", gy); T(ctx, 40, 42, labelMain); LD(ctx, 470, 250, 630, 150, subNote);
      return;
    case "exp_joint":
      R(ctx, 180, 180, 260, 240, c, 4); R(ctx, 520, 180, 260, 240, c, 4); L(ctx, 420, 175, 540, 175, r, 5); D(ctx, 440, 280, 520, 280, "可動隙間"); T(ctx, 40, 42, labelMain); LD(ctx, 480, 175, 620, 115, subNote);
      return;
    case "ceiling":
      R(ctx, 160, 100, 640, 60, c, 4); L(ctx, 280, 160, 280, 340, b, 3); L(ctx, 480, 160, 480, 340, b, 3); L(ctx, 680, 160, 680, 340, b, 3); L(ctx, 180, 340, 780, 340, c, 4); T(ctx, 40, 42, labelMain); LD(ctx, 480, 250, 640, 190, subNote);
      return;
    case "slope_pipe":
      L(ctx, 160, 230, 780, 310, r, 5); L(ctx, 160, 230, 780, 230, gy, 2, "dashed"); D(ctx, 740, 230, 740, 305, "勾配1/100"); T(ctx, 40, 42, labelMain); LD(ctx, 460, 270, 580, 160, subNote);
      return;
    case "manhole":
      R(ctx, 320, 160, 240, 260, c, 4); L(ctx, 140, 240, 320, 240, b, 4); L(ctx, 560, 280, 780, 280, b, 4); L(ctx, 120, 160, 820, 160, gr, 3.5); T(ctx, 40, 42, labelMain); LD(ctx, 440, 260, 620, 120, subNote);
      return;
    case "valve_line":
      L(ctx, 140, 280, 820, 280, b, 4.5); L(ctx, 360, 250, 420, 310, r, 4); L(ctx, 420, 250, 360, 310, r, 4); L(ctx, 360, 250, 360, 310, r, 4); L(ctx, 420, 250, 420, 310, r, 4); C(ctx, 560, 255, 50, 50, r, 4, true); T(ctx, 40, 42, labelMain); LD(ctx, 390, 255, 520, 150, subNote);
      return;
    case "crane_plan":
      R(ctx, 340, 220, 220, 110, c, 4, "solid", true); L(ctx, 300, 160, 360, 220, r, 4); L(ctx, 600, 160, 540, 220, r, 4); L(ctx, 300, 390, 360, 330, r, 4); L(ctx, 600, 390, 540, 330, r, 4); C(ctx, 220, 80, 460, 400, r, 2.5, false); T(ctx, 40, 42, labelMain); LD(ctx, 600, 160, 700, 110, subNote);
      return;
    case "opening":
      R(ctx, 280, 140, 400, 280, c, 4); L(ctx, 280, 140, 680, 420, r, 3.5, "dashed"); L(ctx, 680, 140, 280, 420, r, 3.5, "dashed"); CL(ctx, 260, 120, 440, 320, r); T(ctx, 40, 42, labelMain); LD(ctx, 620, 200, 710, 120, subNote);
      return;
    case "sleeve":
      R(ctx, 180, 130, 600, 310, c, 4); C(ctx, 410, 215, 140, 140, b, 4, true); T(ctx, 40, 42, labelMain); LD(ctx, 535, 255, 670, 160, subNote);
      return;
    case "stair":
      L(ctx, 160, 440, 320, 440, c, 4); L(ctx, 320, 440, 320, 350, c, 4); L(ctx, 320, 350, 460, 350, c, 4); L(ctx, 460, 350, 460, 260, c, 4); L(ctx, 460, 260, 600, 260, c, 4); T(ctx, 40, 42, labelMain); LD(ctx, 460, 305, 620, 380, subNote);
      return;
    case "piping":
      L(ctx, 140, 240, 460, 240, b, 4.5, "pipe_water", "circle", "filled"); L(ctx, 460, 320, 810, 320, r, 4.5, "pipe_drain", "none", "filled"); T(ctx, 40, 42, labelMain); LD(ctx, 540, 320, 660, 210, subNote);
      return;
    case "scaffold":
      R(ctx, 340, 110, 380, 360, c, 4); L(ctx, 240, 90, 240, 470, b, 4); L(ctx, 170, 90, 170, 470, b, 4); L(ctx, 170, 200, 340, 200, r, 4); L(ctx, 170, 340, 340, 340, r, 4); T(ctx, 40, 42, labelMain); LD(ctx, 240, 200, 60, 140, subNote);
      return;
    case "handrail":
      L(ctx, 140, 360, 820, 360, c, 5); L(ctx, 220, 180, 220, 360, b, 4); L(ctx, 480, 180, 480, 360, b, 4); L(ctx, 740, 180, 740, 360, b, 4); L(ctx, 180, 185, 780, 185, r, 4); L(ctx, 180, 270, 780, 270, r, 3); T(ctx, 40, 42, labelMain); LD(ctx, 480, 185, 620, 110, subNote);
      return;
    case "grid_plan":
      R(ctx, 200, 120, 560, 340, c, 4); L(ctx, 386, 120, 386, 460, b, 2.5, "dashed"); L(ctx, 573, 120, 573, 460, b, 2.5, "dashed"); L(ctx, 200, 290, 760, 290, b, 2.5, "dashed"); T(ctx, 40, 42, labelMain); LD(ctx, 573, 290, 690, 160, subNote);
      return;
    case "shutter":
      R(ctx, 360, 110, 160, 140, c, 4); R(ctx, 425, 250, 30, 220, b, 3.5); L(ctx, 220, 470, 740, 470, c, 4); T(ctx, 40, 42, labelMain); LD(ctx, 520, 180, 660, 120, subNote);
      return;
    case "door_plan":
      R(ctx, 220, 240, 120, 40, c, 4); R(ctx, 540, 240, 200, 40, c, 4); L(ctx, 340, 260, 340, 450, b, 4); L(ctx, 340, 450, 540, 260, b, 2.5, "dashed"); T(ctx, 40, 42, labelMain); LD(ctx, 440, 360, 590, 420, subNote);
      return;

    case "flow_v": {
      const steps = (meta?.steps && meta.steps.length ? meta.steps : ["準備・確認", "作業", "確認", "完了"]).slice(0, 5);
      const bw = 420, bh = 62, gap = (400 - steps.length * bh) / Math.max(1, steps.length - 1);
      steps.forEach((s, i) => {
        const y = 95 + i * (bh + gap);
        R(ctx, 480 - bw / 2, y, bw, bh, i === steps.length - 1 ? gr : b, 3.5, "solid", true);
        T(ctx, 480 - approxTextWidth(s, 20) / 2, y + bh / 2 + 7, s, c, 20);
        if (i < steps.length - 1) L(ctx, 480, y + bh, 480, y + bh + gap, c, 3.5, "solid", "none", "filled");
      });
      T(ctx, 40, 42, labelMain); LD(ctx, 690, 130, 740, 95, subNote);
      return;
    }
    case "flow_h": {
      const steps = (meta?.steps && meta.steps.length ? meta.steps : ["準備", "作業", "確認", "完了"]).slice(0, 4);
      const bw = 180, bh = 84, gap = (760 - steps.length * bw) / Math.max(1, steps.length - 1);
      steps.forEach((s, i) => {
        const x = 100 + i * (bw + gap);
        R(ctx, x, 240, bw, bh, i === steps.length - 1 ? gr : b, 3.5, "solid", true);
        T(ctx, x + bw / 2 - approxTextWidth(s, 19) / 2, 240 + bh / 2 + 7, s, c, 19);
        if (i < steps.length - 1) L(ctx, x + bw, 282, x + bw + gap, 282, c, 3.5, "solid", "none", "filled");
      });
      T(ctx, 40, 42, labelMain); LD(ctx, 480, 240, 600, 150, subNote);
      return;
    }
    case "checklist": {
      const items = (meta?.items && meta.items.length ? meta.items : ["確認項目1", "確認項目2", "確認項目3", "確認項目4"]).slice(0, 6);
      R(ctx, 200, 95, 560, 400, c, 4);
      L(ctx, 200, 150, 760, 150, c, 3);
      T(ctx, 230, 138, "確認項目", c, 19); T(ctx, 660, 138, "✓", gr, 19);
      const rh = 345 / items.length;
      items.forEach((s, i) => {
        const y = 150 + i * rh;
        if (i > 0) L(ctx, 200, y, 760, y, gy, 2);
        R(ctx, 228, y + rh / 2 - 13, 26, 26, b, 3);
        T(ctx, 275, y + rh / 2 + 7, s, c, 19);
      });
      L(ctx, 630, 150, 630, 495, gy, 2);
      T(ctx, 40, 42, labelMain); LD(ctx, 760, 120, 790, 90, subNote);
      return;
    }
    case "org": {
      const items = (meta?.items && meta.items.length ? meta.items : ["職長", "作業員A", "作業員B", "誘導員"]).slice(0, 4);
      R(ctx, 360, 100, 240, 70, b, 3.5, "solid", true);
      T(ctx, 480 - approxTextWidth(items[0], 20) / 2, 142, items[0], c, 20);
      const subs = items.slice(1);
      const bw = 210, gap = (760 - subs.length * bw) / Math.max(1, subs.length - 1 || 1);
      L(ctx, 480, 170, 480, 225, c, 3);
      if (subs.length > 1) L(ctx, 100 + bw / 2, 225, 100 + (subs.length - 1) * (bw + gap) + bw / 2, 225, c, 3);
      subs.forEach((s, i) => {
        const x = subs.length === 1 ? 375 : 100 + i * (bw + gap);
        L(ctx, x + bw / 2, 225, x + bw / 2, 275, c, 3);
        R(ctx, x, 275, bw, 70, gr, 3.5, "solid", true);
        T(ctx, x + bw / 2 - approxTextWidth(s, 18) / 2, 317, s, c, 18);
      });
      T(ctx, 40, 42, labelMain); LD(ctx, 600, 135, 700, 100, subNote);
      return;
    }
    case "matrix2x2": {
      const items = (meta?.items && meta.items.length ? meta.items : ["A", "B", "C", "D"]).slice(0, 4);
      const cols = [r, b, gr, gy];
      items.forEach((s, i) => {
        const x = 200 + (i % 2) * 290, y = 110 + Math.floor(i / 2) * 195;
        R(ctx, x, y, 270, 175, cols[i], 3.5, "solid", true);
        T(ctx, x + 135 - approxTextWidth(s, 19) / 2, y + 95, s, c, 19);
      });
      T(ctx, 40, 42, labelMain); LD(ctx, 760, 140, 790, 100, subNote);
      return;
    }
    case "timeline": {
      const items = (meta?.items && meta.items.length ? meta.items : ["準備", "作業", "搬出", "片付け"]).slice(0, 5);
      L(ctx, 220, 105, 220, 480, gy, 2.5, "dashed"); L(ctx, 800, 105, 800, 480, gy, 2.5, "dashed");
      const rh = 360 / items.length;
      items.forEach((s, i) => {
        const y = 120 + i * rh;
        T(ctx, 60, y + rh / 2 + 6, s, c, 17);
        const x = 220 + i * 85, w = Math.min(330, 800 - x);
        R(ctx, x, y + 6, w, rh - 16, i === items.length - 1 ? gr : b, 3, "solid", true);
      });
      T(ctx, 40, 42, labelMain); LD(ctx, 700, 130, 760, 95, subNote);
      return;
    }
    case "route_plan":
      R(ctx, 140, 110, 680, 370, c, 4); R(ctx, 140, 420, 150, 60, gr, 3.5, "solid", true);
      T(ctx, 165, 458, "出入口", c, 18);
      R(ctx, 560, 150, 210, 110, b, 3.5, "solid", true); T(ctx, 600, 212, "作業エリア", c, 18);
      L(ctx, 215, 420, 215, 300, r, 4, "solid", "none", "filled");
      L(ctx, 215, 300, 560, 300, r, 4, "solid", "none", "filled");
      L(ctx, 560, 300, 640, 262, r, 4, "solid", "none", "filled");
      C(ctx, 330, 150, 34, 34, r, 3.5, true); T(ctx, 322, 205, "誘導員", r, 16);
      T(ctx, 40, 42, labelMain); LD(ctx, 665, 150, 720, 105, subNote);
      return;
    case "zone_plan":
      R(ctx, 140, 110, 680, 370, c, 4);
      H(ctx, 380, 150, 400, 290, "diag45", r); R(ctx, 380, 150, 400, 290, r, 3.5, "dashed");
      T(ctx, 470, 305, "立入禁止区域", r, 22);
      [380, 560, 740].forEach((x) => { C(ctx, x, 445, 26, 26, r, 3, true); });
      T(ctx, 200, 300, "通路", gr, 20);
      T(ctx, 40, 42, labelMain); LD(ctx, 580, 150, 660, 105, subNote);
      return;
    case "crane_side":
      L(ctx, 120, 110, 840, 110, c, 6); L(ctx, 120, 132, 840, 132, gy, 3);
      R(ctx, 430, 132, 100, 56, b, 3.5, "solid", true); T(ctx, 448, 168, "ホイスト", c, 16);
      L(ctx, 455, 188, 400, 330, r, 3.5); L(ctx, 505, 188, 560, 330, r, 3.5);
      R(ctx, 300, 330, 360, 42, c, 4, "solid", true); T(ctx, 420, 358, "長尺物・鉄柱", c, 17);
      L(ctx, 120, 470, 840, 470, gy, 3);
      H(ctx, 240, 400, 480, 60, "diag45", r); T(ctx, 400, 438, "吊り荷の下 立入禁止", r, 17);
      T(ctx, 40, 42, labelMain); LD(ctx, 530, 160, 680, 95, subNote);
      return;
    case "cart":
      R(ctx, 220, 240, 460, 36, c, 4, "solid", true); T(ctx, 380, 265, "長物の解体材", c, 17);
      L(ctx, 280, 276, 280, 380, c, 4); L(ctx, 620, 276, 620, 380, c, 4);
      L(ctx, 230, 380, 670, 380, c, 4);
      C(ctx, 255, 380, 52, 52, b, 4, false); C(ctx, 595, 380, 52, 52, b, 4, false);
      L(ctx, 670, 300, 760, 240, gr, 4); C(ctx, 745, 190, 40, 40, gr, 3.5, true);
      L(ctx, 765, 230, 760, 330, gr, 4); L(ctx, 760, 330, 720, 432, gr, 4); L(ctx, 760, 330, 800, 432, gr, 4);
      L(ctx, 180, 456, 820, 456, r, 3.5, "solid", "none", "filled"); T(ctx, 400, 445, "動線", r, 16);
      T(ctx, 40, 42, labelMain); LD(ctx, 450, 240, 560, 150, subNote);
      return;
    case "breaker_slab":
      R(ctx, 140, 380, 680, 70, c, 4); H(ctx, 140, 380, 680, 70, "concrete", gy);
      L(ctx, 420, 170, 500, 380, r, 7); R(ctx, 380, 120, 90, 60, r, 3.5, "solid", true);
      T(ctx, 360, 105, "ブレーカー", r, 17);
      [300, 360, 560, 620].forEach((x, i) => { C(ctx, x, 350 - (i % 2) * 26, 20, 20, gy, 2.5, true); });
      R(ctx, 660, 300, 110, 150, gr, 3.5, "solid", true); T(ctx, 682, 385, "ガラ袋", c, 17);
      T(ctx, 200, 425, "スラブ", c, 17);
      T(ctx, 40, 42, labelMain); LD(ctx, 500, 330, 620, 220, subNote);
      return;
    case "panel_box":
      R(ctx, 300, 100, 360, 380, c, 4); L(ctx, 300, 165, 660, 165, c, 3);
      T(ctx, 420, 142, "分電盤", c, 20);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        R(ctx, 335 + col * 105, 195 + row * 68, 80, 46, row === 0 && col === 0 ? r : b, 3, "solid", true);
      }
      T(ctx, 345, 225, "停電中", r, 15);
      R(ctx, 660, 300, 120, 70, r, 3.5, "solid", true); T(ctx, 682, 342, "施錠・表示", c, 15);
      T(ctx, 40, 42, labelMain); LD(ctx, 480, 165, 620, 105, subNote);
      return;
    default:
      // section（PC版の既定レイアウト）
      R(ctx, 220, 290, 520, 130, c, 4); R(ctx, 390, 130, 180, 160, c, 4); H(ctx, 224, 294, 512, 122, "diag45", gy); T(ctx, 40, 42, labelMain); LD(ctx, 480, 220, 660, 130, subNote);
      return;
  }
}

/** プリセット略図を生成する（blank は空。note は引出線テキストとして含む） */
export function buildPreset(key: string, origin: { x: number; y: number }): { elements: DrawEl[]; nodes: FlowNode[] } {
  if (!key || key === "blank") return { elements: [], nodes: [] };
  const meta = RAW_BY_KEY.get(key);
  const shape = meta ? meta.shape : "section";
  const labelMain = meta ? meta.name.replace(/^\S+\s+\d+\.\s*/, "").replace(/^\d+\.\s*/, "") : "施工確認箇所";
  const subNote = meta && meta.note ? meta.note.split("\n")[1] || meta.note : "寸法・納まり確認";
  const ctx: Ctx = { dx: origin.x, dy: origin.y, els: [] };
  buildShape(ctx, shape, labelMain, subNote, meta);
  return { elements: ctx.els, nodes: [] };
}
