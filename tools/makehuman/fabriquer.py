# Fabrique un joueur avec MakeHuman (module MPFB de Blender, ressources CC0), sans fenêtre :
#
#   outils-3d/blender-5.2.5-windows-x64/blender.exe -b --python tools/makehuman/fabriquer.py -- \
#       --graine 1 --peau young_african_male --cheveux short04 --sortie modeles-bruts/makehuman/joueur-1.glb
#
# Ce qu'il fait, pour une graine donnée (le même joueur à chaque fois) :
# - un homme de vingt-cinq ans, de carrure athlétique commune à tous, d'origine choisie (« --origine » : african, asian,
#   caucasian ou mixte ; sinon d'après la peau) ;
# - une douzaine de traits du visage tirés au hasard (nez, menton, mâchoire, pommettes, yeux, bouche, front, oreilles) ;
# - le squelette « mixamo » de MPFB (ses os portent les noms de Mixamo, comme les mouvements du jeu) ;
# - la version allégée du corps (« --corps », male1591 par défaut), la peau, les yeux, les sourcils, la coiffure et des
#   chaussures de sport (« --chaussures », shoes05 par défaut) ;
# - les bras en croix, devenus la pose de repos (celle du joueur du jeu) ;
# - les ombres des creux de la peau, calculées par Blender dans une image à part (<sortie>-ombres.png) ;
# - l'export en glb (Blender, sans mouvement) et, avec « --apercu », une image de face et de trois quarts.
#
# Les ressources viennent du pack « makehuman_system_assets » (CC0) : voir le README, « Les joueurs MakeHuman ».

import math
import os
import random
import sys

import bpy

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None):
    key = "--" + name
    return ARGS[ARGS.index(key) + 1] if key in ARGS else default


SEED = int(arg("graine", "1"))
SKIN = arg("peau", "young_caucasian_male")
HAIR = arg("cheveux", "short02")
BODY = arg("corps", "male1591")
SHOES = arg("chaussures", "shoes05")
OUT = os.path.abspath(arg("sortie", "modeles-bruts/makehuman/joueur.glb"))
PREVIEW = os.path.abspath(arg("apercu")) if arg("apercu") else None
ORIGIN = arg("origine") or ("african" if "african" in SKIN else "asian" if "asian" in SKIN else "caucasian")

from bl_ext.user_default.mpfb.services.humanservice import HumanService  # noqa: E402
from bl_ext.user_default.mpfb.services.targetservice import TargetService  # noqa: E402
from bl_ext.user_default.mpfb.services.assetservice import AssetService  # noqa: E402

rng = random.Random(SEED)

# Une scène vide (le cube, la lampe et la caméra de départ s'en vont).
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

# ---- Le corps : un homme de vingt-cinq ans, athlétique. Tous les joueurs du jeu ont la même carrure et la même taille
# dans leur fichier (un seul fichier de mouvements leur sert à tous) : le jeu donne à chacun sa taille et sa carrure.
macros = TargetService.get_default_macro_info_dict()
macros["gender"] = 1.0
macros["age"] = 0.5
macros["muscle"] = 0.7
macros["weight"] = 0.46
macros["height"] = 0.55
macros["proportions"] = 0.68
if ORIGIN == "mixte":
    macros["race"] = {"african": 0.45, "caucasian": 0.45, "asian": 0.1}
else:
    main = 0.8 + rng.uniform(0.0, 0.2)
    others = [k for k in ("african", "asian", "caucasian") if k != ORIGIN]
    rest = 1.0 - main
    split = rng.uniform(0.0, 1.0)
    macros["race"] = {ORIGIN: main, others[0]: rest * split, others[1]: rest * (1 - split)}
basemesh = HumanService.create_human(macro_detail_dict=macros, feet_on_ground=True, scale=0.1)

# ---- Le visage : des traits tirés au hasard, chacun dans un sens ou dans l'autre.
FACE = [
    ("nose-hump", 0.7), ("nose-scale-horiz", 0.6), ("nose-scale-vert", 0.5), ("nose-point-width", 0.6),
    ("chin-width", 0.6), ("chin-prominent", 0.6), ("chin-height", 0.5), ("chin-jaw-drop", 0.5),
    ("cheek-bones", 0.6), ("cheek-volume", 0.5), ("eye-scale", 0.4), ("eye-height2", 0.5),
    ("mouth-scale-horiz", 0.5), ("mouth-lowerlip-volume", 0.6), ("forehead-scale-vert", 0.5), ("ear-flap", 0.5),
    ("head-fat", 0.4), ("head-scale-vert", 0.3),
]
chosen = rng.sample(FACE, 12)
for name, spread in chosen:
    side = "incr" if rng.random() < 0.5 else "decr"
    weight = rng.uniform(0.25, 1.0) * spread
    # Un trait des deux côtés du visage (oreilles, joues…) existe en deux exemplaires : la même valeur à gauche et à
    # droite, pour un visage symétrique.
    paths = [TargetService.target_full_path(f"{name}-{side}")]
    if not paths[0]:
        paths = [TargetService.target_full_path(f"{lr}-{name}-{side}") for lr in ("l", "r")]
    for path in paths:
        if path:
            TargetService.load_target(basemesh, path, weight=weight)
        else:
            print(f"FABRIQUER : trait introuvable {name}-{side}")

# ---- La stature : l'origine la change (les hommes « asian » de MakeHuman ont dix centimètres de moins). Le réglage
# « height » est donc cherché, pour chacun, qui lui donne la même stature dans son fichier (« --taille », 1,80 m) : le jeu
# ramenant tout le monde à sa taille, un joueur plus petit dans son fichier y paraîtrait plus large et la tête plus grosse.
from bl_ext.user_default.mpfb.entities.objectproperties import HumanObjectProperties  # noqa: E402
from bl_ext.user_default.mpfb.services.objectservice import ObjectService  # noqa: E402

STATURE = float(arg("taille", "1.80"))
BODY_VERTICES = 13380  # les premiers sommets du corps de base ; les suivants sont des aides (cheveux, vêtements…)


def stature(mesh):
    key = TargetService.create_shape_key(mesh, "mesure", also_create_basis=True, create_from_mix=True)
    zs = [v.co[2] for v in list(key.data)[:BODY_VERTICES]]
    mesh.shape_key_remove(key)
    return max(zs) - min(zs)


def set_height(h):
    HumanObjectProperties.set_value("height", h, entity_reference=basemesh)
    TargetService.reapply_macro_details(basemesh)
    return stature(basemesh)


# Par dichotomie : la stature croît avec le réglage, mais pas en ligne droite (MakeHuman change de cibles à mi-course,
# ce qui faisait tourner en rond une méthode plus rapide). Quatorze essais donnent le millimètre.
lo, hi = 0.0, 1.0
for _ in range(14):
    h = (lo + hi) / 2
    s = set_height(h)
    if abs(s - STATURE) < 0.0005:
        break
    if s < STATURE:
        lo = h
    else:
        hi = h
print(f"FABRIQUER : stature {s:.3f} m (réglage height {h:.3f})")
# Les pieds, de nouveau au sol.
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = basemesh
basemesh.select_set(True)
basemesh.location = (0.0, 0.0, -ObjectService.get_lowest_point(basemesh))
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

# ---- Le squelette : celui de Mixamo (les noms d'os des mouvements du jeu).
rig = HumanService.add_builtin_rig(basemesh, "mixamo")


def asset(fragment, subdir):
    path = AssetService.find_asset_absolute_path(fragment, asset_subdir=subdir)
    if not path:
        raise SystemExit(f"FABRIQUER : ressource introuvable {subdir}/{fragment}")
    return path


# ---- La version allégée du corps, la peau, les yeux, les sourcils, la coiffure.
proxy = HumanService.add_mhclo_asset(asset(f"{BODY}/{BODY}.proxy", "proxymeshes"), basemesh, asset_type="Proxymeshes", material_type="GAMEENGINE")
HumanService.set_character_skin(asset(f"{SKIN}/{SKIN}.mhmat", "skins"), basemesh, bodyproxy=proxy, skin_type="GAMEENGINE")
HumanService.add_mhclo_asset(asset("low-poly/low-poly.mhclo", "eyes"), basemesh, asset_type="Eyes", material_type="GAMEENGINE")
brow = f"eyebrow{rng.randint(1, 12):03d}"
HumanService.add_mhclo_asset(asset(f"{brow}/{brow}.mhclo", "eyebrows"), basemesh, asset_type="Eyebrows", material_type="GAMEENGINE")
HumanService.add_mhclo_asset(asset(f"{HAIR}/{HAIR}.mhclo", "hair"), basemesh, asset_type="Hair", material_type="GAMEENGINE")
# Des chaussures de sport (le jeu les repeint aux couleurs de chaque joueur).
HumanService.add_mhclo_asset(asset(f"{SHOES}/{SHOES}.mhclo", "clothes"), basemesh, asset_type="Clothes", material_type="GAMEENGINE")

# ---- Le relief et les ombres de la peau. Les peaux du pack n'ont qu'une image de couleur, et la version allégée du corps
# (1 600 faces) a des creux trop doux pour faire de l'ombre : sans plus, le joueur paraît en plastique. Le corps de base,
# lui, a tous les détails (paupières, lèvres, arcades, narines, oreilles) : Blender les projette sur la version allégée,
# au repos, tant que les deux sont superposés, dans deux images sur les coordonnées de la peau, que
# tools/makehuman/preparer.ts range avec les autres : le relief (une carte de normales) et les ombres des creux
# (« occlusion ambiante », jusqu'à 12 cm). Les cheveux et les sourcils n'y comptent pas : le jeu peut les raser, et leur
# ombre resterait sur le crâne.
def bake_skin(high, base_path, size=1024, samples=48):
    scene = bpy.context.scene
    low = next(o for o in scene.objects if o.type == "MESH" and BODY in o.name)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    if scene.world is None:
        scene.world = bpy.data.worlds.new("monde")
    scene.world.light_settings.distance = 0.12
    bake = scene.render.bake
    bake.use_selected_to_active = True
    bake.cage_extrusion = 0.01
    bake.max_ray_distance = 0.03
    bake.margin = 8
    hidden = [o for o in scene.objects if o.type == "MESH" and (HAIR in o.name or "eyebrow" in o.name)]
    for obj in hidden:
        obj.hide_render = True
    # La version allégée ne fait pas d'ombre au corps de base qu'elle recouvre presque.
    low.visible_diffuse = low.visible_glossy = low.visible_shadow = low.visible_transmission = False
    for kind, name, colorspace in (("NORMAL", "relief", "Non-Color"), ("AO", "ombres", "sRGB")):
        image = bpy.data.images.new(name, size, size, alpha=False)
        image.colorspace_settings.name = colorspace
        added = []
        for slot in low.material_slots:
            if slot.material and slot.material.use_nodes:
                node = slot.material.node_tree.nodes.new("ShaderNodeTexImage")
                node.image = image
                slot.material.node_tree.nodes.active = node
                added.append((slot.material, node))
        bpy.ops.object.select_all(action="DESELECT")
        high.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, normal_space="TANGENT", use_clear=True)
        image.filepath_raw = f"{base_path}-{name}.png"
        image.file_format = "PNG"
        image.save()
        for material, node in added:
            material.node_tree.nodes.remove(node)
        print(f"FABRIQUER : {name} {image.filepath_raw}")
    low.visible_diffuse = low.visible_glossy = low.visible_shadow = low.visible_transmission = True
    for obj in hidden:
        obj.hide_render = False


bake_skin(basemesh, os.path.splitext(OUT)[0])

# Le corps de base ne sert plus : la version allégée le remplace (elle suit le même squelette).
bpy.data.objects.remove(basemesh, do_unlink=True)


# ---- Les bras en croix : la pose de repos du jeu (src/ui/playerModel.ts découpe les manches le long du bras tendu).
def tpose(rig):
    """Met les bras, les avant-bras et les mains à l'horizontale, puis fait de cette pose la pose de repos."""
    from mathutils import Matrix, Vector

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    # Le côté gauche du personnage est vers +x dans Blender (il regarde vers −y).
    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        for name in (f"mixamorig:{side}Arm", f"mixamorig:{side}ForeArm", f"mixamorig:{side}Hand"):
            bpy.context.view_layer.update()
            pb = rig.pose.bones[name]
            head, tail = pb.head.copy(), pb.tail.copy()
            turn = (tail - head).normalized().rotation_difference(Vector((sign, 0.0, 0.0)))
            pb.matrix = Matrix.Translation(head) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")
    # Chaque maillage prend la pose (son modificateur de squelette appliqué), le squelette en fait son repos, puis le
    # maillage s'y rattache.
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for obj in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        for mod in [m for m in obj.modifiers if m.type == "ARMATURE"]:
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in meshes:
        mod = obj.modifiers.new("Armature", "ARMATURE")
        mod.object = rig


tpose(rig)


# ---- Ce qui sort : le nombre de triangles, puis le fichier.
tris = 0
for obj in bpy.context.scene.objects:
    if obj.type == "MESH":
        mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        n = sum(len(p.vertices) - 2 for p in mesh.polygons)
        groups = ", ".join(vg.name for vg in list(obj.vertex_groups)[:6])
        print(f"FABRIQUER : {obj.name} : {n} triangles, {len(obj.vertex_groups)} groupes ({groups})")
        tris += n
bones = len(rig.data.bones) if rig else 0
print(f"FABRIQUER : total {tris} triangles, {bones} os, visage : {', '.join(n for n, _ in chosen)}")

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", export_animations=False, export_apply=True, export_skins=True,
    export_morph=False, export_yup=True, export_image_format="AUTO",
)
print(f"FABRIQUER : écrit {OUT} ({os.path.getsize(OUT) // 1024} Ko)")

# ---- L'aperçu : de face et de trois quarts, en plan serré sur la tête puis en pied.
if PREVIEW:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x, scene.render.resolution_y = 600, 800
    scene.render.film_transparent = False
    head = rig.pose.bones.get("mixamorig:Head") if rig else None
    top = (rig.matrix_world @ head.head).z + 0.12 if head else 1.75
    cam_data = bpy.data.cameras.new("apercu")
    cam = bpy.data.objects.new("apercu", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    shots = [("tete-face", 0.0, 0.7, top - 0.1, 30), ("tete-34", 35.0, 0.7, top - 0.1, 30), ("pied", 20.0, 3.2, top * 0.55, 35)]
    base, _ = os.path.splitext(PREVIEW)
    for label, angle, dist, z, lens in shots:
        a = math.radians(angle)
        cam.location = (dist * math.sin(a), -dist * math.cos(a), z)
        cam.rotation_euler = (math.radians(90), 0.0, a)
        cam_data.lens = lens
        scene.render.filepath = f"{base}-{label}.png"
        bpy.ops.render.render(write_still=True)
        print(f"FABRIQUER : aperçu {scene.render.filepath}")
