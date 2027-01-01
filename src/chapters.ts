import type { Subject } from "./model";
// Class XI 2026–27. Preserve gaps when earlier chapters have not been released.
export const series: Record<Subject, string[]> = {
	Physics: [
		"Units and Measurements|Units and Measurement",
		"Motion in a Straight Line|Motion in Straight Line",
		"Motion in a Plane|Motion in Plane",
		"Laws of Motion",
		"Work Energy and Power|Work Energy Power",
		"System of Particles and Rotational Motion|Rotational Motion",
		"Gravitation",
		"Mechanical Properties of Solids",
		"Mechanical Properties of Fluids",
		"Thermal Properties of Matter",
		"Thermodynamics",
		"Kinetic Theory|Kinetic Theory of Gases",
		"Oscillations",
		"Waves",
	],
	Chemistry: [
		"Some Basic Concepts of Chemistry|Mole Concept",
		"Structure of Atom|Atomic Structure",
		"Classification of Elements and Periodicity in Properties|Periodic Table",
		"Chemical Bonding and Molecular Structure|Chemical Bonding",
		"Chemical Thermodynamics|Thermodynamics",
		"Equilibrium|Chemical Equilibrium",
		"Redox Reactions",
		"Organic Chemistry Some Basic Principles and Techniques|Organic Chemistry|GOC",
		"Hydrocarbons",
	],
	Mathematics: [
		"Sets",
		"Relations and Functions",
		"Trigonometric Functions|Trigonometry",
		"Complex Numbers and Quadratic Equations|Complex Numbers|Complex Number",
		"Linear Inequalities",
		"Permutations and Combinations|Permutation and Combination",
		"Binomial Theorem",
		"Sequences and Series|Sequence and Series",
		"Straight Lines|Straight Line",
		"Conic Sections",
		"Introduction to Three Dimensional Geometry|3D Geometry",
		"Limits and Derivatives",
		"Statistics",
		"Probability",
	],
	English: [
		"The Portrait of a Lady",
		"A Photograph",
		"We're Not Afraid to Die If We Can All Be Together|We're Not Afraid to Die",
		"Discovering Tut The Saga Continues|Discovering Tut",
		"The Laburnum Top",
		"The Voice of the Rain",
		"Childhood",
		"The Adventure",
		"Silk Road",
		"Father to Son",
		"The Summer of the Beautiful White Horse",
		"The Address",
		"Mother's Day",
		"Birth",
		"The Tale of Melon City",
	],
	"Physical Education": [
		"Changing Trends and Career in Physical Education|Changing Trends and Careers in Physical Education",
		"Olympism Value Education|Olympic Value Education",
		"Yoga",
		"Physical Education and Sports for CWSN",
		"Physical Fitness Health and Wellness",
		"Test Measurement and Evaluation",
		"Fundamentals of Anatomy and Physiology in Sports",
		"Fundamentals of Kinesiology and Biomechanics in Sports",
		"Psychology and Sports",
		"Training and Doping in Sports",
	],
};
const clean = (s: string) =>
	s
		.toLowerCase()
		.replace(/^(?:chapter|ch\.?|unit)?\s*\d+\s*[-.:)]\s*/, "")
		.replaceAll("&", "and")
		.replace(/[^a-z0-9]/g, "");
export function chapterNo(subject: string, title: string) {
	const n =
		series[subject as Subject]?.findIndex((line) =>
			line.split("|").some((alias) => clean(alias) === clean(title)),
		) ?? -1;
	return n < 0 ? undefined : n + 1;
}
export function chapterSort(subject: string, a: string, b: string) {
	return (
		(chapterNo(subject, a) ?? 999) - (chapterNo(subject, b) ?? 999) ||
		a.localeCompare(b, "en", { numeric: true })
	);
}
