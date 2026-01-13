import re

import os



def parse_division_workflow(lines, division):
    stages = []
    div_start = -1
    div_end = len(lines)
    for i, line in enumerate(lines):
        if f'DIVISION: {division}' in line:
            div_start = i
        elif div_start != -1 and i > div_start + 5 and '====' in line:
            div_end = i
            break
    if div_start == -1:
        return []
    i = div_start
    while i < div_end:
        line = lines[i]
        m = re.match(r'\s*(\d+)\.\s+(.+?)\s+\|\s+MobileAppOrder:\s+(\d+)\s+\|\s+OrderID:\s+(\S+)', line)
        if m:
            stage_num, status_name, mobile_order, order_id = m.groups()
            status_type_id = ''
            pizza_status_id = ''
            for j in range(i+1, min(i+6, len(lines))):
                if 'StatusTypeID:' in lines[j]:
                    status_type_id = lines[j].split('StatusTypeID:')[1].strip()
                if 'PizzaStatusID:' in lines[j]:
                    pizza_status_id = lines[j].split('PizzaStatusID:')[1].split('(')[0].strip()
            stages.append({
                'num': stage_num,
                'name': status_name.strip(),
                'order': mobile_order,
                'order_id': order_id,
                'status_type_id': status_type_id,
                'pizza_status_id': pizza_status_id
            })
        i += 1
    return stages

def write_flowchart_table_txt(f, stages):
    headers = ['MobileAppOrder', 'OrderID', 'Status Name', 'StatusTypeID', 'PizzaStatusID']
    f.write("\t".join(headers) + "\n")
    for stage in stages:
        row = [stage['order'], stage['order_id'], stage['name'], stage['status_type_id'], stage['pizza_status_id']]
        f.write("\t".join(row) + "\n")
    f.write("\n")

def main():
    with open('Workflow_Order_Analysis.txt', 'r', encoding='utf-16-le') as f:
        lines = [line.rstrip() for line in f.readlines()]
    divisions = ['2 - IL', '3 - TX', '5 - CA', '6 - FL', '7 - MI', '8 - OH', '10 - OR', '11 - GA', '12 - PA']
    with open('Operator_Lifecycle_Flowcharts.txt', 'w', encoding='utf-8') as f:
        f.write('Operator Lifecycle Flowcharts\n')
        f.write('Each division below shows the operator workflow with StatusTypeID and PizzaStatusID.\n\n')
        for division in divisions:
            f.write(f'Division: {division}\n')
            stages = parse_division_workflow(lines, division)
            if not stages:
                f.write('No workflow data found.\n\n')
                continue
            write_flowchart_table_txt(f, stages)
            f.write('----------------------------------------\n\n')
    print('TXT file created: Operator_Lifecycle_Flowcharts.txt')

if __name__ == '__main__':
    main()
