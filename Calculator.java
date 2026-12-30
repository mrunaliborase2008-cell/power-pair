
import javax.swing.*;
import java.awt.*;
import java.awt.event.*;

public class Calculator extends JFrame implements ActionListener {

    JTextField display;
    JButton[] buttons = new JButton[16];

    String[] values = {
        "7","8","9","/",
        "4","5","6","*",
        "1","2","3","-",
        "C","0","=","+"
    };

    double num1, num2;
    String operator = "";

    Calculator() {
        setTitle("Modern Calculator");
        setSize(350, 480);
        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        setLocationRelativeTo(null);
        setLayout(new BorderLayout(10, 10));
        getContentPane().setBackground(new Color(25, 25, 40));

        display = new JTextField();
        display.setFont(new Font("Arial", Font.BOLD, 30));
        display.setHorizontalAlignment(JTextField.RIGHT);
        display.setEditable(false);
        display.setBackground(new Color(40, 40, 60));
        display.setForeground(Color.WHITE);
        display.setPreferredSize(new Dimension(300, 90));
        add(display, BorderLayout.NORTH);

        JPanel panel = new JPanel(new GridLayout(4, 4, 10, 10));
        panel.setBackground(new Color(25, 25, 40));
        panel.setBorder(BorderFactory.createEmptyBorder(10, 10, 10, 10));

        for (int i = 0; i < 16; i++) {
            buttons[i] = new JButton(values[i]);
            buttons[i].setFont(new Font("Arial", Font.BOLD, 22));
            buttons[i].setFocusPainted(false);
            buttons[i].setForeground(Color.WHITE);

            if (values[i].equals("="))
                buttons[i].setBackground(new Color(0, 180, 130));
            else if ("+-*/".contains(values[i]))
                buttons[i].setBackground(new Color(100, 80, 200));
            else if (values[i].equals("C"))
                buttons[i].setBackground(new Color(220, 65, 75));
            else
                buttons[i].setBackground(new Color(55, 55, 75));

            buttons[i].addActionListener(this);
            panel.add(buttons[i]);
        }

        add(panel, BorderLayout.CENTER);
        setVisible(true);
    }

    public void actionPerformed(ActionEvent e) {
        String s = e.getActionCommand();

        try {
            if (s.matches("[0-9]")) {
                display.setText(display.getText() + s);
            }
            else if (s.equals("C")) {
                display.setText("");
                num1 = 0;
                num2 = 0;
                operator = "";
            }
            else if (s.equals("=")) {
                if (operator.isEmpty() || display.getText().isEmpty())
                    return;

                num2 = Double.parseDouble(display.getText());
                double result = 0;

                switch (operator) {
                    case "+": result = num1 + num2; break;
                    case "-": result = num1 - num2; break;
                    case "*": result = num1 * num2; break;
                    case "/":
                        if (num2 == 0) {
                            display.setText("Cannot divide by zero");
                            operator = "";
                            return;
                        }
                        result = num1 / num2;
                        break;
                }

                display.setText(String.valueOf(result));
                operator = "";
            }
            else {
                if (display.getText().isEmpty()) return;

                num1 = Double.parseDouble(display.getText());
                operator = s;
                display.setText("");
            }
        } catch (NumberFormatException ex) {
            display.setText("Invalid Input");
        }
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> new Calculator());
    }
}
