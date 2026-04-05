use crate::domain::model::{
    DiagramEdge, DiagramNode, DiagramNodeData, ImportResponse, LayoutDirection, Position,
};
use std::collections::HashMap;

const DEFAULT_PACKAGE_WIDTH: f64 = 420.0;
const DEFAULT_PACKAGE_HEIGHT: f64 = 280.0;
const DEFAULT_NODE_WIDTH: f64 = 220.0;
const DEFAULT_NODE_HEIGHT: f64 = 112.0;
const ROOT_GAP_X: f64 = 80.0;
const ROOT_GAP_Y: f64 = 84.0;
const CHILD_GAP_X: f64 = 40.0;
const CHILD_GAP_Y: f64 = 34.0;
const PACKAGE_PADDING_X: f64 = 36.0;
const PACKAGE_PADDING_TOP: f64 = 96.0;
const PACKAGE_PADDING_BOTTOM: f64 = 36.0;
const PACKAGE_PADDING_RIGHT: f64 = 36.0;

enum ScopeFrame {
    Package,
    Together {
        parent_id: Option<String>,
        group_index: usize,
    },
}

pub fn parse_plantuml(plantuml: &str) -> ImportResponse {
    let normalized = normalize_plantuml(plantuml);
    let mut direction = LayoutDirection::LR;
    let mut nodes = Vec::new();
    let mut edges = Vec::new();
    let mut package_stack: Vec<String> = Vec::new();
    let mut scope_stack: Vec<ScopeFrame> = Vec::new();
    let mut scope_counts = HashMap::<String, usize>::new();
    let mut generated_ids = HashMap::<String, usize>::new();
    let mut node_lookup = HashMap::<String, String>::new();
    let mut together_groups = HashMap::<Option<String>, Vec<Vec<String>>>::new();

    for line in normalized
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
    {
        if line.eq_ignore_ascii_case("@startuml") || line.eq_ignore_ascii_case("@enduml") {
            continue;
        }
        if line.eq_ignore_ascii_case("left to right direction") {
            direction = LayoutDirection::LR;
            continue;
        }
        if line.eq_ignore_ascii_case("top to bottom direction") {
            direction = LayoutDirection::TB;
            continue;
        }
        if line.eq_ignore_ascii_case("together {") {
            let parent_id = package_stack.last().cloned();
            let group_index = together_groups.entry(parent_id.clone()).or_default().len();
            together_groups
                .entry(parent_id.clone())
                .or_default()
                .push(Vec::new());
            scope_stack.push(ScopeFrame::Together {
                parent_id,
                group_index,
            });
            continue;
        }

        if line == "}" {
            if let Some(frame) = scope_stack.pop() {
                if matches!(frame, ScopeFrame::Package) {
                    package_stack.pop();
                }
            }
            continue;
        }

        if let Some((label, alias, kind, opens_scope)) = parse_node(line) {
            let is_package = kind == "package";
            let node_id = assign_node_id(alias.as_deref(), &label, &mut generated_ids);
            let node_label = label.clone();
            let parent_id = package_stack.last().cloned();
            let width = is_package.then_some(DEFAULT_PACKAGE_WIDTH);
            let height = is_package.then_some(DEFAULT_PACKAGE_HEIGHT);
            let scope_key = parent_id.clone().unwrap_or_else(|| "__root__".to_string());
            let scope_index = scope_counts.entry(scope_key).or_insert(0);
            let position = default_position(*scope_index, is_package, parent_id.is_some());
            *scope_index += 1;

            nodes.push(DiagramNode {
                id: node_id.clone(),
                r#type: Some(if is_package { "package" } else { "component" }.to_string()),
                parent_id,
                extent: None,
                width,
                height,
                position,
                data: DiagramNodeData {
                    label,
                    kind,
                    width,
                    height,
                },
            });

            register_node_reference(&mut node_lookup, &node_id, &node_label);
            if let Some(alias) = alias.as_deref() {
                register_node_reference(&mut node_lookup, &node_id, alias);
            }
            register_together_node(&mut together_groups, &scope_stack, &node_id);

            if opens_scope {
                package_stack.push(node_id);
                scope_stack.push(ScopeFrame::Package);
            }
            continue;
        }

        if let Some((source, target, label, hidden, relation)) = parse_edge(line) {
            let source = ensure_node_for_reference(
                &source,
                &mut nodes,
                &mut node_lookup,
                &mut scope_counts,
                &mut generated_ids,
            );
            let target = ensure_node_for_reference(
                &target,
                &mut nodes,
                &mut node_lookup,
                &mut scope_counts,
                &mut generated_ids,
            );
            edges.push(DiagramEdge {
                id: format!("{}-{}-{}", source, target, edges.len() + 1),
                source,
                target,
                label,
                relation,
                hidden,
            });
        }
    }

    append_together_edges(&mut edges, &together_groups);
    layout_nodes(&mut nodes, &edges, &direction);
    ImportResponse {
        direction,
        nodes,
        edges,
    }
}

fn default_position(index: usize, is_package: bool, nested: bool) -> Position {
    let index = index as f64;
    if is_package {
        return Position {
            x: (index % 3.0) * 460.0 + 80.0,
            y: (index / 3.0).floor() * 320.0 + 80.0,
        };
    }

    if nested {
        return Position {
            x: (index % 2.0) * 190.0 + 28.0,
            y: (index / 2.0).floor() * 118.0 + 84.0,
        };
    }

    Position {
        x: (index % 4.0) * 240.0 + 120.0,
        y: (index / 4.0).floor() * 160.0 + 120.0,
    }
}

fn layout_nodes(nodes: &mut [DiagramNode], edges: &[DiagramEdge], direction: &LayoutDirection) {
    let mut children_by_parent = std::collections::HashMap::<Option<String>, Vec<usize>>::new();
    for (index, node) in nodes.iter().enumerate() {
        children_by_parent
            .entry(node.parent_id.clone())
            .or_default()
            .push(index);
    }

    layout_group(None, nodes, edges, &children_by_parent, false, direction);
}

fn layout_group(
    parent_id: Option<String>,
    nodes: &mut [DiagramNode],
    edges: &[DiagramEdge],
    children_by_parent: &std::collections::HashMap<Option<String>, Vec<usize>>,
    nested: bool,
    direction: &LayoutDirection,
) -> (f64, f64) {
    let Some(indices) = children_by_parent.get(&parent_id) else {
        return (0.0, 0.0);
    };

    let gap_x = if nested { CHILD_GAP_X } else { ROOT_GAP_X };
    let gap_y = if nested { CHILD_GAP_Y } else { ROOT_GAP_Y };
    let start_x = if nested { PACKAGE_PADDING_X } else { 120.0 };
    let start_y = if nested { PACKAGE_PADDING_TOP } else { 120.0 };

    for index in indices {
        let node_id = nodes[*index].id.clone();
        if nodes[*index].data.kind == "package" {
            let (content_width, content_height) = layout_group(
                Some(node_id),
                nodes,
                edges,
                children_by_parent,
                true,
                direction,
            );
            let width = (content_width + PACKAGE_PADDING_RIGHT).max(DEFAULT_PACKAGE_WIDTH);
            let height = (content_height + PACKAGE_PADDING_BOTTOM).max(DEFAULT_PACKAGE_HEIGHT);
            nodes[*index].width = Some(width);
            nodes[*index].height = Some(height);
            nodes[*index].data.width = Some(width);
            nodes[*index].data.height = Some(height);
        }
    }

    let mut layers = build_layout_layers(&parent_id, indices, nodes, edges);
    if matches!(direction, LayoutDirection::LR) && layers.len() == 1 && layers[0].len() > 2 {
        let chunk_size = if nested { 2 } else { 3 };
        layers = layers[0]
            .chunks(chunk_size)
            .map(|chunk| chunk.to_vec())
            .collect();
    }
    let (_, reverse_adjacency) = build_scope_graph(&parent_id, indices, nodes, edges);
    let mut max_x = start_x;
    let mut max_y = start_y;

    match direction {
        LayoutDirection::LR => {
            let mut x = start_x;
            for (layer_index, layer) in layers.iter().enumerate() {
                let mut y_cursor = start_y;
                let mut layer_width = DEFAULT_NODE_WIDTH;

                for index in layer {
                    let width = node_width(&nodes[*index]);
                    let height = node_height(&nodes[*index]);
                    let desired_y =
                        desired_center_on_axis(*index, &reverse_adjacency, nodes, false)
                            .map(|center| (center - height / 2.0).max(start_y))
                            .unwrap_or(y_cursor);
                    let y = desired_y.max(y_cursor);
                    nodes[*index].position = Position { x, y };
                    layer_width = layer_width.max(width);
                    max_x = max_x.max(x + width);
                    max_y = max_y.max(y + height);
                    y_cursor = y + height + gap_y;
                }

                if layer_index + 1 < layers.len() {
                    x += layer_width + gap_x;
                }
            }
        }
        LayoutDirection::TB => {
            let mut y = start_y;
            for (layer_index, layer) in layers.iter().enumerate() {
                let mut x_cursor = start_x;
                let mut layer_height = DEFAULT_NODE_HEIGHT;

                for index in layer {
                    let width = node_width(&nodes[*index]);
                    let height = node_height(&nodes[*index]);
                    let desired_x = desired_center_on_axis(*index, &reverse_adjacency, nodes, true)
                        .map(|center| (center - width / 2.0).max(start_x))
                        .unwrap_or(x_cursor);
                    let x = desired_x.max(x_cursor);
                    nodes[*index].position = Position { x, y };
                    layer_height = layer_height.max(height);
                    max_x = max_x.max(x + width);
                    max_y = max_y.max(y + height);
                    x_cursor = x + width + gap_x;
                }

                if layer_index + 1 < layers.len() {
                    y += layer_height + gap_y;
                }
            }
        }
    }

    (max_x, max_y)
}

fn build_layout_layers(
    parent_id: &Option<String>,
    indices: &[usize],
    nodes: &[DiagramNode],
    edges: &[DiagramEdge],
) -> Vec<Vec<usize>> {
    let mut layers = Vec::<Vec<usize>>::new();
    let mut indegree = indices
        .iter()
        .map(|index| (*index, 0usize))
        .collect::<HashMap<_, _>>();
    let (adjacency, reverse_adjacency) = build_scope_graph(parent_id, indices, nodes, edges);

    for targets in adjacency.values() {
        for target in targets {
            *indegree.entry(*target).or_default() += 1;
        }
    }

    let mut queue = indices
        .iter()
        .copied()
        .filter(|index| indegree.get(index).copied().unwrap_or_default() == 0)
        .collect::<Vec<_>>();

    if queue.is_empty() {
        queue = indices.to_vec();
    }

    let mut layer_by_index = HashMap::<usize, usize>::new();
    let mut cursor = 0usize;

    while let Some(current) = queue.get(cursor).copied() {
        cursor += 1;
        let current_layer = layer_by_index.get(&current).copied().unwrap_or(0);

        for next in adjacency.get(&current).into_iter().flatten() {
            let next_layer = layer_by_index.get(next).copied().unwrap_or(0);
            if current_layer + 1 > next_layer {
                layer_by_index.insert(*next, current_layer + 1);
            }

            if let Some(value) = indegree.get_mut(next) {
                *value = value.saturating_sub(1);
                if *value == 0 {
                    queue.push(*next);
                }
            }
        }
    }

    for index in indices {
        let layer = layer_by_index.get(index).copied().unwrap_or(0);
        while layers.len() <= layer {
            layers.push(Vec::new());
        }
        layers[layer].push(*index);
    }

    let mut order_by_index = HashMap::<usize, usize>::new();
    for layer in &mut layers {
        layer.sort_by(|left, right| {
            let left_score = barycenter_score(*left, &reverse_adjacency, &order_by_index);
            let right_score = barycenter_score(*right, &reverse_adjacency, &order_by_index);
            left_score
                .partial_cmp(&right_score)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| left.cmp(right))
        });

        for (order, index) in layer.iter().enumerate() {
            order_by_index.insert(*index, order);
        }
    }

    layers
}

fn build_scope_graph(
    parent_id: &Option<String>,
    indices: &[usize],
    nodes: &[DiagramNode],
    edges: &[DiagramEdge],
) -> (HashMap<usize, Vec<usize>>, HashMap<usize, Vec<usize>>) {
    let index_by_id = indices
        .iter()
        .map(|index| (nodes[*index].id.clone(), *index))
        .collect::<HashMap<_, _>>();
    let node_by_id = nodes
        .iter()
        .enumerate()
        .map(|(index, node)| (node.id.clone(), index))
        .collect::<HashMap<_, _>>();
    let mut adjacency = indices
        .iter()
        .map(|index| (*index, Vec::<usize>::new()))
        .collect::<HashMap<_, _>>();
    let mut reverse_adjacency = indices
        .iter()
        .map(|index| (*index, Vec::<usize>::new()))
        .collect::<HashMap<_, _>>();

    for edge in edges {
        let Some(source) = representative_index_for_scope(
            &edge.source,
            parent_id,
            &node_by_id,
            &index_by_id,
            nodes,
        ) else {
            continue;
        };
        let Some(target) = representative_index_for_scope(
            &edge.target,
            parent_id,
            &node_by_id,
            &index_by_id,
            nodes,
        ) else {
            continue;
        };
        if source == target {
            continue;
        }

        adjacency.entry(source).or_default().push(target);
        reverse_adjacency.entry(target).or_default().push(source);
    }

    (adjacency, reverse_adjacency)
}

fn representative_index_for_scope(
    node_id: &str,
    parent_id: &Option<String>,
    node_by_id: &HashMap<String, usize>,
    index_by_id: &HashMap<String, usize>,
    nodes: &[DiagramNode],
) -> Option<usize> {
    let mut current_id = node_id;

    loop {
        let node_index = *node_by_id.get(current_id)?;
        let node = &nodes[node_index];

        if &node.parent_id == parent_id {
            return index_by_id.get(current_id).copied();
        }

        current_id = node.parent_id.as_deref()?;
    }
}

fn barycenter_score(
    index: usize,
    reverse_adjacency: &HashMap<usize, Vec<usize>>,
    order_by_index: &HashMap<usize, usize>,
) -> f64 {
    let Some(parents) = reverse_adjacency.get(&index) else {
        return f64::MAX;
    };

    let orders = parents
        .iter()
        .filter_map(|parent| order_by_index.get(parent))
        .copied()
        .collect::<Vec<_>>();

    if orders.is_empty() {
        return f64::MAX;
    }

    let sum = orders.iter().sum::<usize>() as f64;
    sum / orders.len() as f64
}

fn desired_center_on_axis(
    index: usize,
    reverse_adjacency: &HashMap<usize, Vec<usize>>,
    nodes: &[DiagramNode],
    horizontal: bool,
) -> Option<f64> {
    let neighbors = reverse_adjacency.get(&index)?;
    let mut centers = Vec::new();

    for neighbor in neighbors {
        let node = &nodes[*neighbor];
        let center = if horizontal {
            node.position.x + node_width(node) / 2.0
        } else {
            node.position.y + node_height(node) / 2.0
        };
        centers.push(center);
    }

    if centers.is_empty() {
        return None;
    }

    Some(centers.iter().sum::<f64>() / centers.len() as f64)
}

fn register_together_node(
    together_groups: &mut HashMap<Option<String>, Vec<Vec<String>>>,
    scope_stack: &[ScopeFrame],
    node_id: &str,
) {
    let Some(ScopeFrame::Together {
        parent_id,
        group_index,
    }) = scope_stack
        .iter()
        .rev()
        .find(|frame| matches!(frame, ScopeFrame::Together { .. }))
    else {
        return;
    };

    let Some(groups) = together_groups.get_mut(parent_id) else {
        return;
    };
    let Some(group) = groups.get_mut(*group_index) else {
        return;
    };
    group.push(node_id.to_string());
}

fn append_together_edges(
    edges: &mut Vec<DiagramEdge>,
    together_groups: &HashMap<Option<String>, Vec<Vec<String>>>,
) {
    let mut seen = edges
        .iter()
        .map(|edge| (edge.source.clone(), edge.target.clone(), edge.hidden))
        .collect::<std::collections::HashSet<_>>();

    for groups in together_groups.values() {
        for group in groups {
            for pair in group.windows(2) {
                let key = (pair[0].clone(), pair[1].clone(), true);
                if seen.insert(key.clone()) {
                    edges.push(DiagramEdge {
                        id: format!("{}-{}-together-{}", key.0, key.1, edges.len() + 1),
                        source: key.0,
                        target: key.1,
                        label: None,
                        relation: Some("solid".to_string()),
                        hidden: true,
                    });
                }
            }
        }
    }
}

fn node_width(node: &DiagramNode) -> f64 {
    if node.data.kind == "package" {
        node.width
            .or(node.data.width)
            .unwrap_or(DEFAULT_PACKAGE_WIDTH)
    } else {
        node.width
            .or(node.data.width)
            .unwrap_or_else(|| estimate_node_width(&node.data.label))
            .max(DEFAULT_NODE_WIDTH)
    }
}

fn node_height(node: &DiagramNode) -> f64 {
    if node.data.kind == "package" {
        node.height
            .or(node.data.height)
            .unwrap_or(DEFAULT_PACKAGE_HEIGHT)
    } else {
        node.height
            .or(node.data.height)
            .unwrap_or_else(|| estimate_node_height(&node.data.label))
            .max(DEFAULT_NODE_HEIGHT)
    }
}

fn estimate_node_width(label: &str) -> f64 {
    let longest_line = label.lines().map(|line| line.chars().count()).max().unwrap_or(12) as f64;
    (longest_line * 7.2 + 56.0).clamp(DEFAULT_NODE_WIDTH, 360.0)
}

fn estimate_node_height(label: &str) -> f64 {
    let line_count = label.lines().count().max(1) as f64;
    (line_count * 18.0 + 62.0).clamp(DEFAULT_NODE_HEIGHT, 220.0)
}

fn normalize_plantuml(input: &str) -> String {
    input
        .replace("```plantuml", "")
        .replace("```puml", "")
        .replace("```", "")
        .replace("<br />", "\n")
        .replace("<br/>", "\n")
        .replace("<br>", "\n")
        .replace("\\r\\n", "\n")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("\r\n", "\n")
        .replace("@startuml", "\n@startuml\n")
        .replace("@enduml", "\n@enduml\n")
}

fn parse_node(line: &str) -> Option<(String, Option<String>, String, bool)> {
    if let Some((label, alias)) = parse_package(line) {
        return Some((label, alias, "package".to_string(), true));
    }

    if let Some((label, alias)) = parse_bracket_component(line) {
        return Some((label, alias, "component".to_string(), false));
    }

    for (keyword, kind) in [
        ("component", "component"),
        ("participant", "component"),
        ("node", "node"),
        ("cloud", "cloud"),
        ("folder", "folder"),
        ("database", "database"),
        ("queue", "queue"),
        ("interface", "interface"),
        ("actor", "actor"),
    ] {
        if let Some((label, alias)) = parse_standard_node(line, keyword) {
            return Some((label, alias, kind.to_string(), false));
        }
    }

    for (macro_name, kind) in [
        ("Person", "c4-person"),
        ("SystemDb", "c4-system-db"),
        ("System", "c4-system"),
        ("ContainerDb", "c4-container-db"),
        ("Container", "c4-container"),
        ("ComponentDb", "c4-component-db"),
        ("Component", "c4-component"),
    ] {
        if let Some(result) = parse_c4_macro(line, macro_name) {
            return Some((result.1, Some(result.0), kind.to_string(), false));
        }
    }

    None
}

fn parse_package(line: &str) -> Option<(String, Option<String>)> {
    let rest = line.strip_prefix("package ")?;
    let inner = rest.strip_suffix('{')?.trim();
    if let Some((label, alias)) = inner.split_once(" as ") {
        return Some((
            parse_node_reference(label),
            Some(parse_node_reference(alias)),
        ));
    }

    Some((parse_node_reference(inner), None))
}

fn parse_c4_macro(line: &str, macro_name: &str) -> Option<(String, String)> {
    let inner = line
        .strip_prefix(&format!("{}(", macro_name))?
        .strip_suffix(')')?;
    let parts: Vec<&str> = inner.split(',').collect();
    if parts.len() < 2 {
        return None;
    }
    let alias = parts[0].trim().to_string();
    let label = parts[1].trim().trim_matches('"').to_string();
    Some((alias, label))
}

fn parse_standard_node(line: &str, keyword: &str) -> Option<(String, Option<String>)> {
    let rest = line.strip_prefix(&format!("{} ", keyword))?.trim();
    if let Some((label, alias)) = rest.split_once(" as ") {
        return Some((
            parse_node_reference(label),
            Some(parse_node_reference(alias)),
        ));
    }

    Some((parse_node_reference(rest), None))
}

fn parse_bracket_component(line: &str) -> Option<(String, Option<String>)> {
    let trimmed = line.trim();

    if let Some((label, alias)) = trimmed.split_once(" as ") {
        let label = label.trim();
        if label.starts_with('[') && label.ends_with(']') {
            return Some((
                parse_node_reference(label),
                Some(parse_node_reference(alias)),
            ));
        }
    }

    if trimmed.starts_with('[') && trimmed.ends_with(']') {
        return Some((parse_node_reference(trimmed), None));
    }

    None
}

fn parse_node_reference(value: &str) -> String {
    let trimmed = value.trim().trim_end_matches('{').trim();
    let unwrapped = if trimmed.starts_with('[') && trimmed.ends_with(']') && trimmed.len() >= 2 {
        &trimmed[1..trimmed.len() - 1]
    } else if trimmed.starts_with('"') && trimmed.ends_with('"') && trimmed.len() >= 2 {
        &trimmed[1..trimmed.len() - 1]
    } else {
        trimmed
    };

    unwrapped.trim().to_string()
}

fn normalize_reference_key(value: &str) -> String {
    parse_node_reference(value).to_ascii_lowercase()
}

fn normalize_identifier(value: &str) -> String {
    let mut identifier = value
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character.to_ascii_lowercase()
            } else {
                '_'
            }
        })
        .collect::<String>()
        .trim_matches('_')
        .to_string();

    if identifier.is_empty() {
        identifier = "node".to_string();
    }

    if identifier
        .chars()
        .next()
        .is_some_and(|first| first.is_ascii_digit())
    {
        identifier.insert(0, 'n');
    }

    identifier
}

fn assign_node_id(
    alias: Option<&str>,
    label: &str,
    generated_ids: &mut HashMap<String, usize>,
) -> String {
    let preferred = alias
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| normalize_identifier(label));

    let count = generated_ids.entry(preferred.clone()).or_insert(0);
    if *count == 0 {
        *count = 1;
        return preferred;
    }

    *count += 1;
    format!("{}_{}", preferred, *count)
}

fn register_node_reference(lookup: &mut HashMap<String, String>, node_id: &str, value: &str) {
    let key = normalize_reference_key(value);
    if !key.is_empty() {
        lookup.insert(key, node_id.to_string());
    }
}

fn resolve_edge_endpoint(endpoint: &str, lookup: &HashMap<String, String>) -> String {
    let key = normalize_reference_key(endpoint);
    lookup
        .get(&key)
        .cloned()
        .unwrap_or_else(|| parse_node_reference(endpoint))
}

fn ensure_node_for_reference(
    reference: &str,
    nodes: &mut Vec<DiagramNode>,
    lookup: &mut HashMap<String, String>,
    scope_counts: &mut HashMap<String, usize>,
    generated_ids: &mut HashMap<String, usize>,
) -> String {
    let resolved = resolve_edge_endpoint(reference, lookup);
    if nodes.iter().any(|node| node.id == resolved) {
        return resolved;
    }

    let label = parse_node_reference(reference);
    let node_id = assign_node_id(Some(&resolved), &label, generated_ids);
    let scope_key = "__root__".to_string();
    let scope_index = scope_counts.entry(scope_key).or_insert(0);
    let position = default_position(*scope_index, false, false);
    *scope_index += 1;

    nodes.push(DiagramNode {
        id: node_id.clone(),
        r#type: Some("component".to_string()),
        parent_id: None,
        extent: None,
        width: None,
        height: None,
        position,
        data: DiagramNodeData {
            label: label.clone(),
            kind: "component".to_string(),
            width: None,
            height: None,
        },
    });

    register_node_reference(lookup, &node_id, &label);
    register_node_reference(lookup, &node_id, &resolved);
    node_id
}

fn parse_edge(line: &str) -> Option<(String, String, Option<String>, bool, Option<String>)> {
    if let Some(rest) = line.strip_prefix("Rel(") {
        if let Some(inner) = rest.strip_suffix(')') {
            let parts: Vec<&str> = inner.split(',').collect();
            if parts.len() >= 2 {
                let label = parts
                    .get(2)
                    .map(|value| value.trim().trim_matches('"').to_string());
                return Some((
                    parts[0].trim().to_string(),
                    parts[1].trim().to_string(),
                    label,
                    false,
                    Some("solid".to_string()),
                ));
            }
        }
    }

    let trimmed = line.trim();
    let (relation_part, explicit_label) = match trimmed.split_once(':') {
        Some((relation, label)) => (relation.trim(), Some(label.trim().to_string())),
        None => (trimmed, None),
    };

    for (arrow, reversed, hidden, relation) in [
        ("-[hidden]left->", false, true, "solid"),
        ("-[hidden]right->", false, true, "solid"),
        ("-[hidden]up->", false, true, "solid"),
        ("-[hidden]down->", false, true, "solid"),
        ("-[hidden]->", false, true, "solid"),
        ("<..>", false, false, "bidirectional-dashed"),
        ("<-->", false, false, "bidirectional"),
        ("..>", false, false, "dashed"),
        ("<..", true, false, "reverse-dashed"),
        ("-left->", false, false, "solid"),
        ("-right->", false, false, "solid"),
        ("-up->", false, false, "solid"),
        ("-down->", false, false, "solid"),
        ("-->", false, false, "solid"),
        ("<--", true, false, "reverse"),
        ("->", false, false, "solid"),
        ("<-", true, false, "reverse"),
    ] {
        if let Some((left, right)) = relation_part.split_once(arrow) {
            let (source, target_part) = if reversed {
                (right.trim().to_string(), left.trim().to_string())
            } else {
                (left.trim().to_string(), right.trim().to_string())
            };

            return Some((
                source,
                target_part,
                explicit_label.clone(),
                hidden,
                Some(relation.to_string()),
            ));
        }
    }

    if let Some(parsed) = parse_edge_from_tokens(relation_part) {
        return Some((parsed.0, parsed.1, explicit_label, parsed.2, Some(parsed.3)));
    }

    None
}

fn parse_edge_from_tokens(relation_part: &str) -> Option<(String, String, bool, String)> {
    let tokens: Vec<&str> = relation_part.split_whitespace().collect();
    if tokens.len() < 3 {
        return None;
    }

    let source = tokens.first()?.trim().to_string();
    let target = tokens.last()?.trim().to_string();
    let arrow = tokens[1..tokens.len() - 1].join("");

    if arrow.is_empty() {
        return None;
    }

    let hidden = arrow.contains("[hidden]");
    let looks_like_arrow = arrow.contains("->")
        || arrow.contains("<-")
        || arrow.contains("..>")
        || arrow.contains("<..");

    if !looks_like_arrow {
        return None;
    }

    let reversed = (arrow.contains("<-") || arrow.contains("<.."))
        && !arrow.contains("->")
        && !arrow.contains("..>");
    let relation = if arrow.contains("<..>") {
        "bidirectional-dashed"
    } else if arrow.contains("<-->") {
        "bidirectional"
    } else if reversed && arrow.contains("..") {
        "reverse-dashed"
    } else if reversed {
        "reverse"
    } else if arrow.contains("..>") {
        "dashed"
    } else {
        "solid"
    };

    if reversed {
        Some((target, source, hidden, relation.to_string()))
    } else {
        Some((source, target, hidden, relation.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::parse_plantuml;

    #[test]
    fn imports_edges_from_multiline_labels_and_bidirectional_arrows() {
        let plantuml = r#"@startuml
package "1. Ревизор" {
    component "2. Сервис revizor-\nfinalcheck" as fincheck
    component "3. Компонент\nПЦР-Коннект" as pcr
    database "4. Внутренняя\nБД PostgreSQL" as postgres
    database "5. S3-хранилище" as s3
}
database "6. Хранилище\nсекретов Vault" as vault
queue "7. Kafka-топик\nисходных данных\nплатежей" as source
queue "8. Kafka-топик\nсобытий о наличии\nновых пакетов" as newpacket
component "9. API получения\nпакетов" as api
queue "10. Kafka-топик\nрезультатов\nрассмотрения пакета\nконтролёром" as result
database "11. Хранилища\nпроверенных\nпакетов" as checkedpacket
queue "12. Kafka-топик\nподтверждения\nисходных данных" as checkedsource
queue "13. Kafka-топики\nвыгрузки данных в\nDWH" as dwh
queue "14. Kafka-топик\nзапроса решения\nконтролера" as decisionask
queue "15. Kafka-топик\nстатусов пакета\nплатежей" as status
actor "Контролёр" as controller

fincheck <--> postgres: [1] Хранение результатов проверки\nи исходных данных
fincheck <--> pcr: [2] Подписание пакета платежей
vault --> fincheck: [4] Секреты для работы\nсервиса
decisionask --> controller
controller --> result
@enduml"#;

        let imported = parse_plantuml(plantuml);

        assert_eq!(imported.nodes.len(), 12);
        assert_eq!(imported.edges.len(), 5);
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "fincheck" && edge.target == "postgres"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "fincheck" && edge.target == "pcr"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "vault" && edge.target == "fincheck"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "decisionask" && edge.target == "controller"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "controller" && edge.target == "result"));
    }

    #[test]
    fn imports_edges_for_aliasless_component_syntax() {
        let plantuml = r#"@startuml
component [API Gateway]
database "Main DB"
[API Gateway] --> "Main DB": reads
@enduml"#;

        let imported = parse_plantuml(plantuml);

        assert_eq!(imported.nodes.len(), 2);
        assert_eq!(imported.edges.len(), 1);
        assert!(imported
            .nodes
            .iter()
            .any(|node| node.id == "api_gateway" && node.data.label == "API Gateway"));
        assert!(imported
            .nodes
            .iter()
            .any(|node| node.id == "main_db" && node.data.label == "Main DB"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "api_gateway" && edge.target == "main_db"));
    }

    #[test]
    fn imports_bracket_components_and_directional_arrows() {
        let plantuml = r#"@startuml
[Frontend]
[Backend]
[Frontend] -down-> [Backend]: calls
@enduml"#;

        let imported = parse_plantuml(plantuml);

        assert_eq!(imported.nodes.len(), 2);
        assert_eq!(imported.edges.len(), 1);
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "frontend" && edge.target == "backend"));
    }

    #[test]
    fn imports_dotted_arrows() {
        let plantuml = r#"@startuml
component A
component B
A ..> B: async
@enduml"#;

        let imported = parse_plantuml(plantuml);

        assert_eq!(imported.edges.len(), 1);
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "a" && edge.target == "b"));
    }

    #[test]
    fn creates_implicit_nodes_from_edges_only() {
        let plantuml = r#"@startuml
A --> B
A --> C
B --> D
@enduml"#;

        let imported = parse_plantuml(plantuml);

        assert_eq!(imported.nodes.len(), 4);
        assert_eq!(imported.edges.len(), 3);
        assert!(imported
            .nodes
            .iter()
            .any(|node| node.id == "a" && node.data.label == "A"));
        assert!(imported
            .nodes
            .iter()
            .any(|node| node.id == "d" && node.data.label == "D"));
    }

    #[test]
    fn imports_sequence_style_participants_and_edges() {
        let plantuml = r#"@startuml
actor User
participant "Web App" as Web
participant "API Server" as API
database DB
queue Queue
participant "Worker" as Worker

User -> Web : request
Web -> API : rest call
API -> DB : read/write
API -> Queue : send job
Queue -> Worker : deliver task
Worker -> DB : update result
@enduml"#;

        let imported = parse_plantuml(plantuml);

        assert_eq!(imported.nodes.len(), 6);
        assert_eq!(imported.edges.len(), 6);
        assert!(imported
            .nodes
            .iter()
            .any(|node| node.id == "Web" && node.data.label == "Web App"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "user" && edge.target == "Web"));
        assert!(imported
            .edges
            .iter()
            .any(|edge| edge.source == "Queue" && edge.target == "Worker"));
    }
}
