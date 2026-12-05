export type AlergenoId = 'gluten'|'crustaceos'|'huevo'|'pescado'|'cacahuete'|'soja'|'leche'|'frutos_cascara'|'apio'|'mostaza'|'sesamo'|'sulfitos'|'altramuz'|'moluscos';
export type NivelAlergeno = 'contiene'|'trazas'|'desconocido';          // ausente = no contiene
export type EtiquetaIng = 'carne'|'cerdo'|'pescado'|'marisco'|'huevo'|'lacteo'|'lactosa'|'miel'|'gelatina'|'alcohol'|'origen_animal'|'pescado_alto_mercurio'|'crudo_riesgo'|'fruto_seco_entero';
export type DietaId = 'vegetariana'|'vegana'|'pescetariana'|'sin_gluten'|'sin_lactosa'|'halal'|'embarazo'|'nino';
export type Franja = 'desayuno'|'comida'|'cena';
export type Cadena = 'carrefour'|'aldi'|'alcampo'|'mercadona'|'dia'|'lidl'|'eroski';
export type CategoriaPlato = 'legumbre'|'pescado'|'carne'|'huevo'|'pasta_arroz'|'verdura'|'sopa'|'desayuno';
export interface Ingrediente { id: string; nombre: string; unidad: 'g'|'ml'|'ud'; seccion: string;
  alergenos: Partial<Record<AlergenoId, NivelAlergeno>>; alergenosRevisado: boolean;
  etiquetas: EtiquetaIng[]; temporada?: number[] /*1-12*/; basico?: boolean;
  precioOrientativo?: { euros: number; cantidad: number; fecha: string } }
export interface LineaReceta { ingrediente: string; cantidadPorRacion: number; texto: string; opcional?: boolean }
export interface Variante { id: string; nombre: string; sustituye: Record<string, string> } // ingId → ingId
export interface Receta { id: string; nombre: string; franjas: Franja[]; tiempoMin: number; categoria: CategoriaPlato;
  ingredientes: LineaReceta[]; pasos: string[]; tanda: boolean; congelable: boolean; variantes?: Variante[] }
export interface Producto { id: string; cadena: Cadena; ingrediente: string; nombre: string; url?: string; cantidad: number }
export interface PrecioLector { producto: string; euros: number; fecha: string }        // ISO yyyy-mm-dd
export interface PrecioUsuario { cadena: Cadena; ingrediente: string; euros: number; cantidad: number; fecha: string }
export interface Catalogo { ingredientes: Ingrediente[]; recetas: Receta[]; productos: Producto[] }
export interface Persona { id: string; nombre: string; edad: number; racion: number;
  alergias: AlergenoId[]; evitar: AlergenoId[]; dietas: DietaId[]; noMeGusta: string[] }
export interface Hueco { /* 0 = lunes */ dia: 0|1|2|3|4|5|6; franja: Franja; comensales: string[] /*persona ids*/; tiempoMax: number; fijada?: string /*receta id*/ }
