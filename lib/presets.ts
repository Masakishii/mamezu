// 略図プリセット160種（PC版 mamezu_presets.js の UNIQUE_PRESETS_160 と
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
];

const CAT_LABEL = new Map(PRESET_CATEGORIES.map((c) => [c.id, c.label]));

/** 略図プリセット一覧（160種＋blank） */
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
function buildShape(ctx: Ctx, shape: string, labelMain: string, subNote: string): void {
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
  buildShape(ctx, shape, labelMain, subNote);
  return { elements: ctx.els, nodes: [] };
}
