// Referências para consulta humana. Só o texto autoral da ficha solicitada sai em lookup().
const w3c=spec=>({url:'https://www.w3.org/TR/'+spec+'/',rights:'W3C permissive document license'});
const gl=name=>({url:'https://github.com/KhronosGroup/OpenGL-Refpages/blob/main/gl4/'+name+'.xml',rights:'Khronos, Open Publication License 1.0'});
const book=chapter=>({url:'https://openstax.org/books/calculus-volume-2/pages/'+chapter,rights:'OpenStax, CC BY-NC-SA 4.0, link only'});
export const sources={
	parametric:book('7-1-parametric-equations'),polar:book('7-3-polar-coordinates'),
	period:{url:'https://dlmf.nist.gov/4.14',rights:'NIST DLMF, restricted, link only'},
	transform:w3c('css-transforms-1'),color:w3c('css-color-4'),time:w3c('web-animations-1'),
	distance:gl('distance'),edge:gl('smoothstep'),shader:w3c('WGSL'),
};

export const cards=[
	{id:'orbit',refs:['parametric','period'],math:'p = c + (a cos θ, b sin θ)',
		pt:'Orbitar sem deslocar o centro. Aumente a para alargar a órbita e mantenha b. Alterar θ muda a posição, não a forma. Com b zero o caminho vira segmento.',
		en:'Orbit a fixed center. Increase a for a wider path and keep b. Changing θ moves the point along the path. Zero b collapses it to a segment.'},
	{id:'polar',refs:['polar','shader'],math:'r = R + A cos(nθ + φ)',
		pt:'Faça lobos em torno do centro. n inteiro positivo conta ondulações, A controla profundidade. Com A maior que R o raio muda de sinal. Trate o centro antes de calcular o ângulo.',
		en:'Build lobes about a center. Positive integer n counts ripples and A sets their depth. If A exceeds R the radius changes sign. Handle the center before computing its angle.'},
	{id:'wave',refs:['period'],math:'h = A sin(kx + φ)',
		pt:'Mais cristas no mesmo espaço pedem maior |k|. A muda a altura. A fase desloca as cristas, mantendo o espaçamento. Menos de dois pixels por ciclo pode inverter o movimento aparente.',
		en:'Raise |k| to pack more crests into the same space. A sets height. Phase shifts crests without changing spacing. Fewer than two pixels per cycle can reverse apparent motion.'},
	{id:'field',refs:['distance','edge'],math:'d = length(p − c) − r; D = min(d₁,d₂)',
		pt:'Una discos com interior negativo. A fronteira fica em D zero. Faça uma transição suave entre −w e w com w positivo. Alargar a transição difere de ampliar o raio. O mínimo pode perder a distância exata dentro da união.',
		en:'Combine disks with negative interior. D zero marks the contour. Smooth from −w to w for positive w. Increasing softness differs from enlarging the radius. The minimum may lose exact distance inside the union.'},
	{id:'mirror',refs:['transform','shader'],math:'q = (|x − cx|, y − cy)',
		pt:'Reflita um motivo pelo eixo vertical. Mova cx para deslocar o eixo de todo o desenho. O valor absoluto pode criar uma dobra no encontro. Para uma junção suave confira a inclinação ali.',
		en:'Mirror a motif across a vertical axis. Move cx to shift the axis globally. Absolute value may turn a slope into a corner. Check the slope at the seam for a smooth join.'},
	{id:'pivot',refs:['transform'],math:'q = R(−θ)(p − c)',
		pt:'Para girar uma textura em torno de c, consulte o campo no ponto inversamente girado. Trocar a ordem de translação e rotação muda o pivô. No canvas y cresce para baixo.',
		en:'Rotate a texture around c by sampling its field at the inverse-rotated point. Swapping translation and rotation changes the pivot. Canvas y increases downward.'},
	{id:'bow',refs:['parametric','transform'],math:'x = c + a y²',
		pt:'Arqueie um fio lateralmente. Com y centrado, o sinal de a escolhe o lado da abertura. |a| amplia a distância entre centro e pontas. O termo linear inclina o fio, não inverte sua concavidade.',
		en:'Bend a strand sideways. For centered y, the sign of a selects the opening direction. |a| increases the difference between center and ends. A linear term tilts the strand without reversing concavity.'},
	{id:'hue',refs:['color'],math:'OKLCH(L C h)',
		pt:'Troque o matiz h mantendo luminosidade L e croma C dentro da gama. Subir L clareia. Em C zero, variar h não colore o cinza. Temperatura de cor não se reduz à intensidade do vermelho.',
		en:'Change hue h at fixed lightness L and chroma C within gamut. Raise L to lighten. With zero C, hue changes leave gray unchanged. Warmth is not red intensity alone.'},
	{id:'ramp',refs:['color'],math:'C(t) = (1 − t) C₀ + t C₁',
		pt:'Para um degradê, escolha o espaço antes de misturar. RGB linear e sRGB codificado dão meios diferentes. Em matiz angular escolha o caminho na volta. Com transparência, pré-multiplique os canais de cor aplicáveis.',
		en:'Pick an interpolation space first. Linear RGB and encoded sRGB have different midpoints. Choose a path around the hue circle. With transparency premultiply applicable color components.'},
	{id:'pulse',refs:['period','time'],math:'θ(t) = 2π n t/T + φ',
		pt:'Acelere sem aumentar a excursão. n inteiro dá voltas completas por T positivo. A fase muda a partida. Confira tempos intermediários e a emenda em RGBA. Extremos iguais podem esconder ciclos extras.',
		en:'Speed up without increasing excursion. Integer n sets whole turns per positive T. Phase sets the start. Inspect intermediate times and the RGBA seam. Equal endpoints can hide extra cycles.'},
];

export function lookup(id,lang) {
	if (!['en','pt'].includes(lang)) throw Error('unsupported language');
	const card=cards.find(c=>c.id===id);
	return card ? card.math+' — '+card[lang] : '';
}
