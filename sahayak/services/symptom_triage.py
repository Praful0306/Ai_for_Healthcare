"""
Symptom-based triage (rule layer).

The clinical engine scores vitals only, so a case with no vitals entered always
came out LOW, even with clear danger signs in the symptoms. This module reads
the symptom text (English plus common Hindi / Hinglish words) and returns a
risk level, the danger signs it found and matching advice, following ICMR /
IMNCI / NVBDCP referral rules. The final risk is the higher of the two.
"""
import re
from typing import Optional

LEVELS = ["LOW", "MEDIUM", "HIGH", "EMERGENCY"]


def _has(text: str, words) -> bool:
    """Word-start match; short words (<= 4 letters) must match whole words ("son" not in "person")."""
    for w in words:
        w = w.strip()
        pat = r"\b" + re.escape(w) + (r"\b" if len(w) <= 4 else "")
        if re.search(pat, text):
            return True
    return False


def _fever_days(text: str) -> int:
    """Longest 'N days/din' mentioned, or 0."""
    word_nums = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
                 "ten": 10, "fourteen": 14, "ek": 1, "do": 2, "teen": 3, "char": 4, "paanch": 5}
    days = 0
    for num, unit in re.findall(r"(\d+|[a-z]+)\s*(?:-|\s)?\s*(day|days|din|week|weeks|hafte|hafta)", text):
        n = int(num) if num.isdigit() else word_nums.get(num, 0)
        if unit.startswith(("week", "haft")):
            n *= 7
        days = max(days, n)
    return days


FEVER = ("fever", "bukhar", "bukhaar", "jwar", "temperature", "taap", "102", "103", "104")
EMERGENCY_SIGNS = {
    "unconscious or not responding": ("unconscious", "behosh", "not responding", "fainted", "collapsed", "unresponsive"),
    "convulsions / fits": ("seizure", "convulsion", "fits", "fit", "daura", "jhatke", "mirgi"),
    "severe breathing difficulty": ("not breathing", "can't breathe", "cannot breathe", "saans nahi", "gasping", "blue lips", "lips blue"),
    "chest pain": ("chest pain", "seene me dard", "seene mein dard", "heart pain"),
    "heavy bleeding": ("heavy bleeding", "bleeding heavily", "khoon bah", "vomiting blood", "blood vomit", "khoon ki ulti"),
    "snake bite / poisoning": ("snake bite", "snakebite", "saanp", "poison", "zeher", "pesticide"),
    "stroke signs": ("face drooping", "slurred speech", "paralysis", "one side weak", "lakwa"),
}
HIGH_SIGNS = {
    "breathing difficulty": ("breathless", "difficulty breathing", "breathing difficulty", "shortness of breath",
                             "saans phool", "saans lene me", "fast breathing", "chest indrawing"),
    "bleeding (gums, nose, stool or urine)": ("bleeding gums", "gum bleeding", "nose bleed", "nosebleed", "blood in stool",
                                              "blood in urine", "black stool", "masoode se khoon", "naak se khoon"),
    "severe dehydration": ("no urine", "not passing urine", "sunken eyes", "very thirsty", "not drinking", "peshab nahi"),
    "stiff neck or confusion": ("stiff neck", "neck stiffness", "confused", "confusion", "drowsy", "very sleepy"),
    "jaundice": ("jaundice", "yellow eyes", "yellow skin", "peeliya", "piliya"),
    "severe abdominal pain": ("severe abdominal pain", "severe stomach pain", "pet me tez dard", "severe pain in abdomen"),
    "persistent vomiting": ("persistent vomiting", "vomiting everything", "can't keep anything down", "baar baar ulti"),
    "coughing blood": ("coughing blood", "blood in sputum", "khoon wali khansi"),
}
DENGUE_SIGNS = ("rash", "joint pain", "body pain", "pain behind eyes", "behind the eyes", "eye pain",
                "retro-orbital", "jodon me dard", "aankh ke peeche")
MALARIA_SIGNS = ("chills", "shivering", "rigor", "kapkapi", "thand lag")
DIARRHOEA = ("diarrhoea", "diarrhea", "loose motion", "loose stool", "dast", "watery stool")
VOMITING = ("vomit", "ulti")
COUGH = ("cough", "khansi", "khaansi")
PREGNANT = ("pregnant", "pregnancy", "garbhvati", "garbhavati", "months pregnant")
PREG_DANGER = ("bleeding", "swelling", "headache", "blurred vision", "fits", "convulsion", "pain", "fever",
               "baby not moving", "less movement", "water broke")
INFANT = ("newborn", "infant", "baby", "month old", "months old", "shishu", "navjat")
CHILD = ("child", "bachcha", "bachche", "bachchi", "kid", "son", "daughter", "year old", "years old", "beta", "beti")


def symptom_triage(symptoms: str, patient_context: Optional[str] = None) -> dict:
    text = " " + (symptoms or "").lower() + " "
    ctx = (patient_context or "").lower()
    both = text + " " + ctx
    level = "LOW"
    flags: list[str] = []
    recs: list[str] = []

    def raise_to(lv: str):
        nonlocal level
        if LEVELS.index(lv) > LEVELS.index(level):
            level = lv

    for label, words in EMERGENCY_SIGNS.items():
        if _has(text, words):
            flags.append(label)
            raise_to("EMERGENCY")
    for label, words in HIGH_SIGNS.items():
        if _has(text, words):
            flags.append(label)
            raise_to("HIGH")

    has_fever = _has(text, FEVER)
    days = _fever_days(text)
    dengue_hits = sum(1 for w in DENGUE_SIGNS if _has(text, (w,)))
    pregnant = _has(both, PREGNANT)
    infant = _has(text, INFANT)
    child = infant or _has(text, CHILD)

    if pregnant and _has(text, PREG_DANGER):
        flags.append("danger sign in pregnancy")
        raise_to("HIGH")
    if infant and (has_fever or _has(text, ("not feeding", "not sucking", "doodh nahi"))):
        flags.append("sick young infant")
        raise_to("HIGH")
    if has_fever and dengue_hits >= 2:
        flags.append("possible dengue (fever with rash / joint or eye pain)")
        raise_to("HIGH")
    elif has_fever and dengue_hits == 1:
        raise_to("MEDIUM")
    if has_fever and days >= 7:
        flags.append(f"fever for {days} days")
        raise_to("HIGH")
    elif has_fever and days >= 3:
        raise_to("MEDIUM")
    if has_fever and _has(text, MALARIA_SIGNS):
        raise_to("MEDIUM")
    if has_fever and child:
        raise_to("MEDIUM")
    if _has(text, DIARRHOEA) or _has(text, VOMITING):
        raise_to("MEDIUM")
    if _has(text, COUGH) and days >= 14:
        flags.append("cough for 2 weeks or more (test for TB)")
        raise_to("MEDIUM")
    if has_fever and days >= 2:
        raise_to("MEDIUM")

    # Advice that matches what was found
    if level == "EMERGENCY":
        recs += [
            "Call 108 now and take the patient to the nearest hospital.",
            "If drowsy or unconscious, lay the patient on their side; give nothing by mouth.",
            "Inform the PHC medical officer and the family immediately.",
        ]
    elif level == "HIGH":
        recs += [
            "Refer to the PHC / CHC today for a doctor's review. Do not wait.",
            "If the patient gets worse on the way (fits, unconscious, breathing trouble), call 108.",
        ]
    elif level == "MEDIUM":
        recs += [
            "See a doctor at the PHC within 24 hours if there is no improvement.",
            "Recheck the patient tomorrow and look for danger signs.",
        ]

    if has_fever and level != "LOW":
        recs.append("Paracetamol for fever (dose by weight), plenty of fluids, and tepid sponging.")
    if has_fever and dengue_hits >= 1:
        recs.append("Test for dengue (NS1 / IgM) and platelet count. Avoid aspirin and ibuprofen.")
    if has_fever and _has(text, MALARIA_SIGNS):
        recs.append("Do a malaria rapid test (RDT) today.")
    if _has(text, DIARRHOEA):
        recs.append("Give ORS after every loose stool; children also need zinc for 14 days.")
    if _has(text, COUGH) and days >= 14:
        recs.append("Collect a sputum sample for TB testing (NTEP).")
    if pregnant:
        recs.append("Pregnant patient: inform the ANM and arrange an ANC check at the PHC.")

    return {"level": level, "red_flags": flags, "recommendations": recs}


def merge_risk(vitals_level: str, symptom_level: str) -> str:
    a = LEVELS.index(vitals_level) if vitals_level in LEVELS else 0
    b = LEVELS.index(symptom_level) if symptom_level in LEVELS else 0
    return LEVELS[max(a, b)]
