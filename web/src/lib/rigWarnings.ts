export function rigWarningLabel(warning:string,ja:boolean):string {
  if(!ja) return warning;
  const exact:Record<string,string>={
    "Mesh":"立方体以外のメッシュ形状は未対応です",
    "External / missing texture":"外部または不足しているテクスチャがあります",
    "Missing element":"参照先の要素が見つかりません",
    "Outliner":"未対応のアウトライナー構造があります",
    "Unbound animator":"ボーンに結び付かないアニメーターがあります",
    "Expression / invalid key":"式または無効なキーフレームは未対応です"
  };
  if(exact[warning]) return exact[warning];
  if(warning.startsWith("Unsupported interpolation: ")) return `補間形式「${warning.slice("Unsupported interpolation: ".length)}」は未対応です`;
  if(warning.startsWith("Unsupported animation: ")) return `アニメーション「${warning.slice("Unsupported animation: ".length)}」はプレビューできません`;
  return warning;
}
