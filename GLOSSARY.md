# HAMM

A Home Assistant dashboard for a magic mirror. The admin panel arranges **Cards** into **Layouts**, and the mirror shows the **Active layout**.

## Language

### Arrangement

**Layout**:
A named arrangement of **Rows** for the mirror's screen. There can be several.
_Avoid_: page, dashboard, view

**Active layout**:
The one **Layout** the mirror is currently showing.

**Row**:
A horizontal band in a **Layout** that holds **Columns** side by side.
_Avoid_: group (the older name, still used in code)

**Column**:
A vertical stack of **Cards** inside a **Row**. A Column with one **Card** looks like just that Card, but it keeps its own sizing.
_Avoid_: cell, slot

**Card**:
One piece of content on the mirror, such as weather, a calendar, a camera or a list of entities. It sits in a **Column**.
_Avoid_: widget, tile, component

**Card type**:
The kind of a **Card**, which sets its fields and how it renders, e.g. Weather or Calendar.
_Avoid_: component

### Editing

**Layout draft**:
The admin panel's unsaved working copy of one **Layout**. The preview shows it, and the mirror sees none of it until it is saved.
_Avoid_: edit session, working tree
