package dev.mythiceditor.core;

import java.util.regex.Pattern;

public final class Kinds {
    public static final String SKILL = "skill";
    public static final String MOB = "mob";
    public static final String ITEM = "item";
    public static final String DROPTABLE = "droptable";
    public static final String STAT = "stat";
    public static final String PIN = "pin";
    public static final String PLACEHOLDER = "placeholder";
    public static final String RANDOMSPAWN = "randomspawn";
    public static final String EQUIPMENTSET = "equipmentset";
    public static final String ARCHETYPE = "archetype";
    public static final String TALENTTREE = "talenttree";
    public static final String REAGENT = "reagent";
    public static final String EXPERIENCECURVE = "experiencecurve";
    public static final String EXPERIENCESOURCE = "experiencesource";
    public static final String POINT = "point";
    public static final String MENU = "menu";
    public static final String ACHIEVEMENT = "achievement";
    public static final String ENCHANTMENT = "enchantment";

    /** MythicMobs internal names: letters, digits, underscore, dash, dot. No spaces, no YAML-significant characters. */
    public static final Pattern ID = Pattern.compile("^[A-Za-z0-9_][A-Za-z0-9_.\\-]{0,63}$");

    private Kinds() {}

    public static boolean validId(String id) {
        return id != null && ID.matcher(id).matches();
    }
}
