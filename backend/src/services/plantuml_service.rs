use std::collections::{HashMap, HashSet};

use crate::domain::model::{DiagramEdge, DiagramGraphPayload, DiagramNode, LayoutDirection};

const ROW_THRESHOLD: f64 = 140.0;

pub fn generate_plantuml(payload: &DiagramGraphPayload) -> String {
    let uses_c4 = payload.nodes.iter().any(|node| is_c4_kind(&node.data.kind));
    let mut lines = vec!["@startuml".to_string()];

    if uses_c4 {
        lines.push("!include <C4/C4_Context>".to_string());
        lines.push("!include <C4/C4_Container>".to_string());
        lines.push("!include <C4/C4_Component>".to_string());
    }

    lines.push(payload.direction.as_plantuml().to_string());
    lines.push(String::new());

    let rows_by_parent = group_nodes_by_parent(&payload.nodes);
    render_scope(None, 0, &rows_by_parent, &mut lines);

    let hidden_edges = dedupe_edges(
        rows_by_parent
            .values()
            .flat_map(|rows| {
                rows.iter()
                    .flat_map(|row| build_hidden_edges(row, &payload.direction))
            })
            .collect(),
    );

    if !hidden_edges.is_empty() {
        lines.push(String::new());
        lines.extend(hidden_edges);
    }

    if !payload.edges.is_empty() {
        lines.push(String::new());
        for edge in &payload.edges {
            lines.push(edge_line(edge, payload));
        }
    }

    lines.push("@enduml".to_string());
    lines.join("\n")
}

fn group_nodes_by_parent(nodes: &[DiagramNode]) -> HashMap<Option<String>, Vec<Vec<DiagramNode>>> {
    let mut grouped: HashMap<Option<String>, Vec<DiagramNode>> = HashMap::new();
    for node in nodes {
        grouped
            .entry(node.parent_id.clone())
            .or_default()
            .push(node.clone());
    }

    grouped
        .into_iter()
        .map(|(parent, mut siblings)| {
            siblings.sort_by(|left, right| left.position.y.total_cmp(&right.position.y));

            let mut rows: Vec<Vec<DiagramNode>> = Vec::new();
            for node in siblings {
                if let Some(last_row) = rows.last_mut() {
                    let baseline = last_row[0].position.y;
                    if (node.position.y - baseline).abs() <= ROW_THRESHOLD {
                        last_row.push(node);
                        continue;
                    }
                }
                rows.push(vec![node]);
            }

            for row in &mut rows {
                row.sort_by(|left, right| left.position.x.total_cmp(&right.position.x));
            }

            (parent, rows)
        })
        .collect()
}

fn render_scope(
    parent_id: Option<String>,
    indent: usize,
    rows_by_parent: &HashMap<Option<String>, Vec<Vec<DiagramNode>>>,
    lines: &mut Vec<String>,
) {
    let Some(rows) = rows_by_parent.get(&parent_id) else {
        return;
    };

    for row in rows {
        if row.len() > 1 {
            lines.push(format!("{}together {{", indentation(indent)));
            for node in row {
                render_node(node, indent + 1, rows_by_parent, lines);
            }
            lines.push(format!("{}}}", indentation(indent)));
        } else if let Some(node) = row.first() {
            render_node(node, indent, rows_by_parent, lines);
        }
    }
}

fn render_node(
    node: &DiagramNode,
    indent: usize,
    rows_by_parent: &HashMap<Option<String>, Vec<Vec<DiagramNode>>>,
    lines: &mut Vec<String>,
) {
    if node.data.kind == "package" {
        lines.push(format!("{}{} {{", indentation(indent), node_line(node)));
        render_scope(Some(node.id.clone()), indent + 1, rows_by_parent, lines);
        lines.push(format!("{}}}", indentation(indent)));
        return;
    }

    lines.push(format!("{}{}", indentation(indent), node_line(node)));
}

fn build_hidden_edges(nodes: &[DiagramNode], direction: &LayoutDirection) -> Vec<String> {
    if nodes.len() < 2 {
        return Vec::new();
    }

    nodes
        .windows(2)
        .map(|pair| {
            let arrow = match direction {
                LayoutDirection::LR => "-[hidden]->",
                LayoutDirection::TB => "-[hidden]down->",
            };
            format!(
                "{} {} {}",
                sanitize_identifier(&pair[0].id),
                arrow,
                sanitize_identifier(&pair[1].id)
            )
        })
        .collect()
}

fn node_line(node: &DiagramNode) -> String {
    let alias = sanitize_identifier(&node.id);
    let label = escape_text(&node.data.label);

    match node.data.kind.as_str() {
        "package" => format!("package \"{}\" as {}", label, alias),
        "node" => format!("node \"{}\" as {}", label, alias),
        "cloud" => format!("cloud \"{}\" as {}", label, alias),
        "folder" => format!("folder \"{}\" as {}", label, alias),
        "database" => format!("database \"{}\" as {}", label, alias),
        "queue" => format!("queue \"{}\" as {}", label, alias),
        "interface" => format!("interface \"{}\" as {}", label, alias),
        "actor" => format!("actor \"{}\" as {}", label, alias),
        "c4-person" => format!("Person({}, \"{}\")", alias, label),
        "c4-system" => format!("System({}, \"{}\")", alias, label),
        "c4-system-db" => format!("SystemDb({}, \"{}\")", alias, label),
        "c4-container" => format!("Container({}, \"{}\")", alias, label),
        "c4-container-db" => format!("ContainerDb({}, \"{}\")", alias, label),
        "c4-component" => format!("Component({}, \"{}\")", alias, label),
        "c4-component-db" => format!("ComponentDb({}, \"{}\")", alias, label),
        _ => format!("component \"{}\" as {}", label, alias),
    }
}

fn edge_line(edge: &DiagramEdge, payload: &DiagramGraphPayload) -> String {
    let source = sanitize_identifier(&edge.source);
    let target = sanitize_identifier(&edge.target);
    let label = edge.label.clone().unwrap_or_else(|| "Связь".to_string());

    if edge.hidden {
        let hidden_arrow = match payload.direction {
            LayoutDirection::LR => "-[hidden]->",
            LayoutDirection::TB => "-[hidden]down->",
        };
        return format!("{} {} {}", source, hidden_arrow, target);
    }

    let relation = edge.relation.as_deref().unwrap_or("solid");

    let is_c4_edge = payload
        .nodes
        .iter()
        .filter(|node| node.id == edge.source || node.id == edge.target)
        .any(|node| is_c4_kind(&node.data.kind));

    if is_c4_edge && relation == "solid" {
        format!("Rel({}, {}, \"{}\")", source, target, escape_text(&label))
    } else {
        let arrow = relation_arrow(relation);
        if label.trim().is_empty() {
            format!("{} {} {}", source, arrow, target)
        } else {
            format!("{} {} {} : {}", source, arrow, target, escape_text(&label))
        }
    }
}

fn relation_arrow(relation: &str) -> &'static str {
    match relation {
        "dashed" => "..>",
        "reverse" => "<--",
        "reverse-dashed" => "<..",
        "bidirectional" => "<-->",
        "bidirectional-dashed" => "<..>",
        _ => "-->",
    }
}

fn is_c4_kind(kind: &str) -> bool {
    kind.starts_with("c4-")
}

fn escape_text(value: &str) -> String {
    value.replace('"', "\\\"")
}

fn dedupe_edges(lines: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    lines
        .into_iter()
        .filter(|line| seen.insert(line.clone()))
        .collect()
}

fn sanitize_identifier(value: &str) -> String {
    let mut sanitized = value
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character
            } else {
                '_'
            }
        })
        .collect::<String>();
    if let Some(first) = sanitized.chars().next() {
        if first.is_ascii_digit() {
            sanitized.insert(0, 'N');
        }
    }
    sanitized
}

fn indentation(level: usize) -> String {
    "  ".repeat(level)
}
